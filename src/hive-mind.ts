import type {
  ILeaderboardProvider,
  LeaderboardEntry,
} from '@gravllift/halo-helpers';
import { handleWhen, retry } from 'cockatiel';
import { BehaviorSubject, Subject, bufferTime, filter, map } from 'rxjs';
import { MessageAction, Room, joinRoom } from 'trystero';

export type HiveMindLeaderboardProvider = Pick<
  ILeaderboardProvider,
  | 'addLeaderboardEntries'
  | 'getEntries'
  | 'getAllEntries'
  | 'getCurrentKnowledge'
  | 'getDeltaEntries'
  | 'getDiscovererId'
>;

type RoomLeaderboard = {
  room: Room;
  leaderboardProvider: HiveMindLeaderboardProvider;
  reconnect: () => void;
};
let roomLeaderboard: RoomLeaderboard | undefined;

let sendCsrEntriesAction: MessageAction<LeaderboardEntry[]>;
let requestEntriesAction: MessageAction<Record<string, number> | null>;
let roomClosing: Promise<void> | undefined;
let lifecycleVersion = 0;
const reconnectPolicy = retry(
  handleWhen(
    (e) =>
      e.name === 'InvalidStateError' || e.message.includes('InvalidStateError'),
  ),
  {
    maxAttempts: 2,
  },
);
reconnectPolicy.onFailure(({ handled }) => {
  if (handled) {
    roomLeaderboard?.reconnect();
  }
});

function checkConnection() {
  if (roomLeaderboard && Object.keys(roomLeaderboard.room.getPeers()).length) {
    void requestEntries();
  }
}

function isDisconnected(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('DataChannel is closed') ||
      ('kind' in error && error.kind === 'disconnected'))
  );
}

const browserAddEventListener: unknown = Reflect.get(
  globalThis,
  'addEventListener',
);
const browserDocument: unknown = Reflect.get(globalThis, 'document');
if (
  typeof browserAddEventListener === 'function' &&
  typeof browserDocument === 'object' &&
  browserDocument !== null &&
  'visibilityState' in browserDocument
) {
  Reflect.apply(browserAddEventListener, globalThis, [
    'visibilitychange',
    () => {
      if (browserDocument.visibilityState === 'visible') {
        checkConnection();
      }
    },
  ]);
}

const _peerStatus$ = new BehaviorSubject<Record<string, number | null>>({});
export const peerStatus$ = _peerStatus$.asObservable();
const _selfId$ = new BehaviorSubject<string | undefined>(undefined);
export const selfId$ = _selfId$.asObservable();

const requestEntriesCalls = new Set<string>();

export async function ensureJoin(
  leaderboard: HiveMindLeaderboardProvider,
  rtcPolyfill?: unknown,
) {
  if (process.env['NEXT_PUBLIC_DISABLE_HIVE_MIND'] === 'true') {
    console.warn('Hive Mind is disabled via environment variable.');
    return;
  }

  const version = ++lifecycleVersion;
  if (roomClosing) {
    await roomClosing;
  }
  if (version !== lifecycleVersion || roomLeaderboard) {
    return;
  }

  try {
    roomLeaderboard = {
      room: joinRoom(
        {
          appId: 'halo-query',
          rtcPolyfill: rtcPolyfill as Parameters<
            typeof joinRoom
          >[0]['rtcPolyfill'],
        },
        'leaderboard-3',
      ),
      leaderboardProvider: leaderboard,

      reconnect() {
        if (roomLeaderboard) {
          const currentVersion = lifecycleVersion;
          void closeRoom().then(() => {
            if (currentVersion === lifecycleVersion) {
              void ensureJoin(leaderboard, rtcPolyfill);
            }
          });
        } else {
          console.error('No room to reconnect to');
        }
      },
    };
    const room = roomLeaderboard.room;
    sendCsrEntriesAction = room.makeAction<LeaderboardEntry[]>('sendCsrs');
    requestEntriesAction = room.makeAction<Record<string, number> | null>(
      'request',
    );

    room.onError((error) => console.error('Hive Mind room error:', error));
    void room
      .getSelf()
      .then(({ peerId }) => {
        if (roomLeaderboard?.room === room) {
          _selfId$.next(peerId);
        }
      })
      .catch((error) => console.error('Hive Mind identity error:', error));

    room.onPeerJoin(({ peerId }) => {
      _peerStatus$.next({ ..._peerStatus$.value, [peerId]: null });
      void requestEntries();
    });
    room.onPeerLeave(({ peerId }) => {
      const { [peerId]: _, ...rest } = _peerStatus$.value;
      _peerStatus$.next(rest);
    });

    sendCsrEntriesAction.onReceiveProgress((percent, { peerId }) => {
      _peerStatus$.next({ ..._peerStatus$.value, [peerId]: percent });
    });
    sendCsrEntriesAction.onMessage(async (data, { peerId }) => {
      _peerStatus$.next({ ..._peerStatus$.value, [peerId]: null });
      await leaderboard.addLeaderboardEntries(data);
    });

    requestEntriesAction.onMessage(async (peerKnowledgeMap, { peerId }) => {
      if (requestEntriesCalls.has(peerId)) {
        return;
      }
      requestEntriesCalls.add(peerId);

      try {
        let entries: LeaderboardEntry[] = [];
        if (peerKnowledgeMap) {
          leaderboard.getCurrentKnowledge().then(async (knowledgeMap) => {
            for (const [key, value] of Object.entries(peerKnowledgeMap)) {
              const currentVersion = knowledgeMap.get(key) ?? -1;
              if (value > currentVersion) {
                try {
                  // Peer has more recent data than us, request their entries
                  await requestEntriesAction.send(
                    Object.fromEntries(knowledgeMap),
                    { target: peerId },
                  );
                } catch (e) {
                  if (isDisconnected(e)) {
                    console.log(
                      `Could not send request to ${peerId} because their DataChannel is closed.`,
                    );
                  } else {
                    throw e;
                  }
                }
                return;
              }
            }
          });

          entries = await leaderboard.getDeltaEntries(peerKnowledgeMap);
        } else {
          entries = await leaderboard.getAllEntries();
        }

        if (entries.length > 0) {
          await sendEntriesToPeer(entries, peerId);
        }
      } catch (e) {
        console.error(e);
      } finally {
        requestEntriesCalls.delete(peerId);
      }
    });

    requestEntries();
  } catch (e) {
    if (
      e instanceof Error &&
      (e.message ===
        "Failed to construct 'RTCPeerConnection': Cannot create so many PeerConnections" ||
        ('errors' in e &&
          Array.isArray(e.errors) &&
          e.errors.some(
            (err) =>
              err.message ===
              "Failed to construct 'RTCPeerConnection': Cannot create so many PeerConnections",
          )))
    ) {
      return;
    }
    throw e;
  }
}

function closeRoom(): Promise<void> {
  if (!roomLeaderboard) {
    return roomClosing ?? Promise.resolve();
  }
  const room = roomLeaderboard.room;
  roomLeaderboard = undefined;
  _selfId$.next(undefined);
  _peerStatus$.next({});
  roomClosing = room.leave().finally(() => {
    roomClosing = undefined;
  });
  return roomClosing;
}

export function leave() {
  lifecycleVersion++;
  return closeRoom();
}

// Don't send duplicate data to the same peer
const sendQueue = new Map<
  string,
  { entries: LeaderboardEntry[]; promise: Promise<void> }[]
>();
async function _sendEntriesToPeer(entries: LeaderboardEntry[], peerId: string) {
  await reconnectPolicy.execute(async () => {
    try {
      await sendCsrEntriesAction.send(entries, { target: peerId });
    } catch (e) {
      if (isDisconnected(e)) {
        console.log(
          `Could not send request to ${peerId} because their DataChannel is closed.`,
        );
      } else {
        throw e;
      }
    }
  });
}

async function sendEntriesToPeer(
  entries: LeaderboardEntry[],
  peerId: string,
): Promise<void> {
  const peerRequestsInProcess = sendQueue.get(peerId) ?? [];

  for (const { entries: queueEntries, promise } of peerRequestsInProcess) {
    if (
      queueEntries.length === entries.length &&
      queueEntries.every((entry, i) => entry.matchId === entries[i].matchId)
    ) {
      return promise;
    }
  }

  const promise = _sendEntriesToPeer(entries, peerId);
  promise.finally(() => {
    if (peerRequestsInProcess.length === 1) {
      sendQueue.delete(peerId);
    } else {
      const idx = peerRequestsInProcess.findIndex(
        (qe) => qe.promise === promise,
      );
      peerRequestsInProcess.splice(idx, 1);
    }
  });
  peerRequestsInProcess.push({ entries, promise });
  sendQueue.set(peerId, peerRequestsInProcess);

  return promise;
}

const sendEntriesToAllSubject$ = new Subject<LeaderboardEntry[]>();
sendEntriesToAllSubject$
  .pipe(
    bufferTime(2000),
    map((e) => e.flat()),
    filter((e) => e.length > 0),
  )
  .subscribe((entries) => {
    if (!roomLeaderboard) {
      return;
    }

    for (const peerId of Object.keys(roomLeaderboard.room.getPeers())) {
      sendEntriesToPeer(entries, peerId);
    }
  });

export const sendLeaderboardEntriesToAllPeers = (data: LeaderboardEntry[]) => {
  sendEntriesToAllSubject$.next(data);
};

const peerCount = 4;
export const requestEntries = async () => {
  if (!roomLeaderboard) {
    return;
  }

  // Choose peer(s) at random and request
  let peers = Object.keys(roomLeaderboard.room.getPeers());
  if (peers.length === 0) {
    console.warn('No peers available to request entries from.');
    return;
  }

  let chosenPeers: Set<string>;
  if (peers.length <= peerCount) {
    chosenPeers = new Set(peers);
  } else {
    chosenPeers = new Set();
    while (chosenPeers.size < peerCount) {
      const randomIndex = Math.floor(Math.random() * peers.length);
      chosenPeers.add(peers[randomIndex]);
      peers.splice(randomIndex, 1);
    }
  }
  const knowledgeMap =
    await roomLeaderboard.leaderboardProvider.getCurrentKnowledge();
  for (const peerId of chosenPeers) {
    if (!roomLeaderboard) {
      return;
    }
    await reconnectPolicy.execute(async () => {
      try {
        await requestEntriesAction.send(
          Object.fromEntries(knowledgeMap.entries()),
          { target: peerId },
        );
      } catch (e) {
        if (isDisconnected(e)) {
          console.log(
            `Could not send request to ${peerId} because their DataChannel is closed.`,
          );
        } else {
          throw e;
        }
      }
    });
  }
};
