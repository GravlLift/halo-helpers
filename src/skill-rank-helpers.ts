import { MatchSkill } from 'halo-infinite-api';

type SingleDimensionTierCounterfactual = {
  Bronze: number;
  Silver: number;
  Gold: number;
  Platinum: number;
  Diamond: number;
  Onyx: number;
};

export function computeSkill(
  value: number,
  counterFactuals: SingleDimensionTierCounterfactual,
  higherIsBetter: boolean,
) {
  if (
    !Number.isFinite(value) ||
    !['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Onyx'].every((tier) =>
      Number.isFinite(
        counterFactuals[tier as keyof SingleDimensionTierCounterfactual],
      ),
    )
  ) {
    return undefined;
  }

  let divisionValues: {
    lower: number;
    upper: number;
  };
  let divisionMMRs: {
    lower: number;
    upper: number;
  };
  if (
    (higherIsBetter && value < counterFactuals.Silver) ||
    (!higherIsBetter && value >= counterFactuals.Silver)
  ) {
    divisionValues = {
      lower: counterFactuals.Bronze,
      upper: counterFactuals.Silver,
    };
    divisionMMRs = {
      lower: 0,
      upper: 300,
    };
  } else if (
    (higherIsBetter && value < counterFactuals.Gold) ||
    (!higherIsBetter && value >= counterFactuals.Gold)
  ) {
    divisionValues = {
      lower: counterFactuals.Silver,
      upper: counterFactuals.Gold,
    };
    divisionMMRs = {
      lower: 300,
      upper: 600,
    };
  } else if (
    (higherIsBetter && value < counterFactuals.Platinum) ||
    (!higherIsBetter && value >= counterFactuals.Platinum)
  ) {
    divisionValues = {
      lower: counterFactuals.Gold,
      upper: counterFactuals.Platinum,
    };
    divisionMMRs = {
      lower: 600,
      upper: 900,
    };
  } else if (
    (higherIsBetter && value < counterFactuals.Diamond) ||
    (!higherIsBetter && value >= counterFactuals.Diamond)
  ) {
    divisionValues = {
      lower: counterFactuals.Platinum,
      upper: counterFactuals.Diamond,
    };
    divisionMMRs = {
      lower: 900,
      upper: 1200,
    };
  } else {
    divisionValues = {
      lower: counterFactuals.Diamond,
      upper: counterFactuals.Onyx,
    };
    divisionMMRs = {
      lower: 1200,
      upper: 1500,
    };
  }

  const denominator = divisionValues.upper - divisionValues.lower;
  if (!Number.isFinite(denominator) || denominator === 0) {
    return undefined;
  }

  const result =
    ((value - divisionValues.lower) / denominator) *
      (divisionMMRs.upper - divisionMMRs.lower) +
    divisionMMRs.lower;
  return Number.isFinite(result) ? result : undefined;
}

export function isValidCounterfactual(
  counterFactuals: MatchSkill<1 | 0>['Counterfactuals'],
  stat: 'Kills' | 'Deaths',
): counterFactuals is MatchSkill<0>['Counterfactuals'] {
  if (
    !counterFactuals?.TierCounterfactuals ||
    !counterFactuals.SelfCounterfactuals
  ) {
    return false;
  }

  const self = counterFactuals.SelfCounterfactuals[stat];
  if (typeof self !== 'number' || !Number.isFinite(self) || self < 0) {
    return false;
  }
  const tiers = counterFactuals.TierCounterfactuals;
  return (
    ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Onyx'] as const
  ).every((tier) => {
    const value = tiers[tier]?.[stat];
    return typeof value === 'number' && Number.isFinite(value);
  });
}

export function isValidStatPerformance(
  statPerformances: MatchSkill<1 | 0>['StatPerformances'],
): statPerformances is Exclude<typeof statPerformances, {}> {
  return (
    !!statPerformances &&
    'Kills' in statPerformances &&
    'Deaths' in statPerformances
  );
}

export function skillRank(
  skill:
    | Pick<MatchSkill<1 | 0>, 'StatPerformances' | 'Counterfactuals'>
    | undefined,
  stat: 'Kills' | 'Deaths',
  expectedOrCount: 'Expected' | 'Count',
) {
  if (skill == null) {
    return undefined;
  }

  if (!isValidCounterfactual(skill.Counterfactuals, stat)) {
    return undefined;
  }
  const tierCounterfactuals: MatchSkill['Counterfactuals']['TierCounterfactuals'] =
    skill.Counterfactuals.TierCounterfactuals;

  let value: number;
  if (
    isValidStatPerformance(skill.StatPerformances) &&
    typeof skill.StatPerformances[stat][expectedOrCount] === 'number' &&
    Number.isFinite(skill.StatPerformances[stat][expectedOrCount])
  ) {
    value = skill.StatPerformances[stat][expectedOrCount] as number;
  } else if (
    typeof skill.Counterfactuals.SelfCounterfactuals[stat] === 'number'
  ) {
    value = skill.Counterfactuals.SelfCounterfactuals[stat] as number;
  } else {
    return undefined;
  }
  return computeSkill(
    value,
    Object.fromEntries(
      Object.entries(tierCounterfactuals).map(([k, counterfactual]) => {
        const s = counterfactual[stat];
        return [k, typeof s === 'number' ? s : 0];
      }),
    ) as SingleDimensionTierCounterfactual,
    stat === 'Kills',
  );
}

export function skillRankCombined(
  skill: MatchSkill<1 | 0> | undefined,
  expectedOrCount: 'Expected',
) {
  const values = [];

  const killSkillRank = skillRank(skill, 'Kills', expectedOrCount);
  if (killSkillRank != null && Number.isFinite(killSkillRank)) {
    values.push(killSkillRank);
  }

  const deathSkillRank = skillRank(skill, 'Deaths', expectedOrCount);
  if (deathSkillRank != null && Number.isFinite(deathSkillRank)) {
    values.push(deathSkillRank);
  }

  return values.length > 0 ? values.average() : undefined;
}

const subTierModulo = (csrValue: number) =>
  Math.max(Math.floor((csrValue % 300) / 50), 0);

export function getTierSubTierForSkill(skillValue: number): {
  Tier: string;
  SubTier: number;
} {
  let Tier: string;
  let SubTier: number;
  if (skillValue < 300) {
    Tier = 'Bronze';
  } else if (skillValue < 600) {
    Tier = 'Silver';
  } else if (skillValue < 900) {
    Tier = 'Gold';
  } else if (skillValue < 1200) {
    Tier = 'Platinum';
  } else if (skillValue < 1500) {
    Tier = 'Diamond';
  } else {
    Tier = 'Onyx';
  }

  if (Tier === 'Onyx') {
    SubTier = 0;
  } else {
    SubTier = subTierModulo(skillValue);
  }

  return { Tier, SubTier };
}

export function divisionImageSrc(playlistCsr: {
  Tier: string;
  SubTier: number;
  MeasurementMatchesRemaining?: number;
  InitialMeasurementMatches?: number;
}) {
  let tier = playlistCsr.Tier.toLowerCase();
  let subTier: number;
  if (tier === 'onyx') {
    subTier = 1;
  } else if (tier === '') {
    tier = 'unranked';
    subTier =
      (playlistCsr.InitialMeasurementMatches ?? 0) -
      (playlistCsr.MeasurementMatchesRemaining ?? 0);
  } else {
    subTier = playlistCsr.SubTier + 1;
  }

  return `https://www.halowaypoint.com/images/halo-infinite/csr/${tier}_${subTier}.png`;
}

/**
 * Estimate Halo Infinite pre-match Mode MMR and party size using POST-MATCH data.
 *
 * Requires:
 *   - Post-match skill API response (the `Value` array, or the bare array)
 *   - Game type from post-match match metadata (not present in the skill response)
 *
 * These are empirical estimates, not official Halo formulas or confirmed
 * party information. The Mode MMR model was refitted using the 170-match
 * November 2026 archive. Match-held-out validation is limited, players may
 * recur across matches, and performance on future matches is unknown.
 * No pre-match inputs are needed when calling recoverHaloModeMmr().
 */

export enum GameType {
  RankedSlayer = 'c2d20d44-8606-4669-b894-afae15b3524f', // Ranked:Slayer
  RankedStrongholds = '22b8a0eb-0d02-4eb3-8f56-5f63fc254f83', // 'Ranked:Strongholds'
  RankedKingOfTheHill = '88c22b1f-2d64-48b9-bab1-26fe4721fb23', // Ranked:King of the Hill
  RankedCtf3Captures = '4cb279b7-a064-4df6-9058-02cdc6825d93', // Ranked:CTF 3 Captures'
  RankedCtf5Captures = '507191c6-a492-4331-b2ae-a172101eb23e', // Ranked:CTF 5 Captures
  RankedOddball = '751bcc9d-aace-45a1-8d71-358f0bc89f7e', // Ranked:Oddball
}

type PartySize = 1 | 2 | 3 | 4;

export type SkillEntry = {
  Id: string; // e.g., "xuid(2533274792999908)"
  Result: MatchSkill | null;
};

export type PostMatchSkills = SkillEntry[] | { Value: SkillEntry[] };

export type PartyConfiguration =
  | 'solo+trio'
  | 'two-solos+duo'
  | 'four-solos'
  | 'two-duos'
  | 'four-stack'
  | 'unknown';

export type RecoveredPlayer = {
  xuid: string;
  teamId: number;
  expectedKills: number;
  expectedDeaths: number;
  esr: number;
  /** Inferred using a heuristic; not confirmed party membership. */
  partySize: PartySize | null;
  /** Same key means inferred same party. Null means pairing cannot be inferred. */
  partyKey: string | null;
  /** Speculative empirical estimate, not the official Mode MMR. */
  estimatedModeMmr: number | null;
  /** Speculative conversion of estimatedModeMmr; not an official skill value. */
  modeMmrSkill: number | null;
  /** The fallback does not require a party classification and is less reliable. */
  modeMmrMethod: 'party-aware' | 'counterfactual-fallback' | null;
};

export type RecoveredTeam = {
  teamId: number;
  /** Speculative heuristic classification, not confirmed party membership. */
  configuration: PartyConfiguration;
  teamMmr: number;
  averageEsr: number;
  teamMmrMinusAverageEsr: number;
  /** Whether the heuristic inferred pairings; this is not verified party data. */
  pairingsKnown: boolean;
  method: 'tier-curves' | 'team-mmr-gap' | 'unresolved';
};

export type RecoveryResult = {
  players: RecoveredPlayer[];
  teams: RecoveredTeam[];
  warnings: string[];
};

// MMR ≈ base + slope * (ESR - 1500)/100 + adjustment[party size]
// Joint least-squares fit on 920 player records, using inferred party sizes.
// Party offsets are pooled across modes, relative to size two. The match split
// was evaluated before refitting all eligible observations; players can recur.
const ESR_TO_MODE_MMR_CALIBRATIONS: Record<
  GameType,
  {
    base: number;
    slope: number;
  }
> = {
  [GameType.RankedSlayer]: {
    // Ranked:Slayer
    base: 11.548898012,
    slope: 0.943538849,
  },
  [GameType.RankedStrongholds]: {
    // 'Ranked:Strongholds'
    base: 17.7104311128,
    slope: 1.1648647924,
  },
  [GameType.RankedKingOfTheHill]: {
    // Ranked:King of the Hill
    base: 15.2941915183,
    slope: 1.2454934835,
  },
  [GameType.RankedCtf3Captures]: {
    // Ranked:CTF 3 Captures
    base: 17.623459666,
    slope: 1.2175711799,
  },
  [GameType.RankedCtf5Captures]: {
    // Ranked:CTF 5 Captures
    base: 17.5695209064,
    slope: 1.2738392896,
  },
  [GameType.RankedOddball]: {
    // Ranked:Oddball
    base: 15.8560051209,
    slope: 1.2853406216,
  },
};

const MODE_MMR_TO_SKILL_CALIBARTIONS: Record<
  GameType,
  {
    multiplier: number;
    offset: number;
  }
> = {
  [GameType.RankedSlayer]: {
    multiplier: 104.67764085,
    offset: 308.44951965,
  },
  [GameType.RankedStrongholds]: {
    multiplier: 84.950959,
    offset: 11.01862859,
  },
  [GameType.RankedKingOfTheHill]: {
    multiplier: 79.46829699,
    offset: 298.52479706,
  },
  [GameType.RankedCtf3Captures]: {
    multiplier: 81.05466072,
    offset: 89.01592573,
  },
  [GameType.RankedCtf5Captures]: {
    multiplier: 79.16491775,
    offset: 124.68992316,
  },
  [GameType.RankedOddball]: {
    multiplier: 76.53852485,
    offset: 300.43907534,
  },
};

const PARTY_MMR_ADJUSTMENT: Record<PartySize, number> = {
  1: -0.2040024126,
  2: 0,
  3: 0.0649891015,
  4: 0.1935891409,
};

// Match-held-out fits to pre-match mmr_when_teamed. The features
// use the Diamond-to-Onyx line even below Diamond; do not confuse these with
// the piecewise ESR returned by skillRankCombined.
const FALLBACK_CALIBRATIONS: Record<GameType, [number, number, number]> = {
  [GameType.RankedKingOfTheHill]: [15.2256463024, -0.365799138, 4.125832868],
  [GameType.RankedSlayer]: [11.4854874279, -0.2949080953, 3.1007623007],
  [GameType.RankedCtf3Captures]: [17.5095501137, -1.2792780264, 4.9062880274],
  [GameType.RankedOddball]: [15.7338785165, -0.1722555458, 4.1197420934],
  [GameType.RankedCtf5Captures]: [17.6125996011, 0.6188789566, 2.8157948916],
  [GameType.RankedStrongholds]: [17.6735697773, 0.5821774519, 2.9702910739],
};

type InternalPlayer = RecoveredPlayer & {
  onyxKills: number;
  teamMmr: number;
  fallbackModeMmr: number | null;
};

/**
 * `gameType` is available in normal post-match match metadata, not in the
 * post-match skill response itself. No pre-match records are accessed.
 */
export function recoverHaloModeMmr(args: {
  skillData: PostMatchSkills;
  gameType: GameType;
}): RecoveryResult {
  const entries = Array.isArray(args.skillData)
    ? args.skillData
    : args.skillData.Value;
  const calibration = ESR_TO_MODE_MMR_CALIBRATIONS[args.gameType];
  const warnings: string[] = [];

  const internal: InternalPlayer[] = [];
  for (const entry of entries) {
    const r = entry.Result;
    const c = r?.Counterfactuals;
    if (
      !r ||
      !c ||
      !isValidCounterfactual(c, 'Kills') ||
      !isValidCounterfactual(c, 'Deaths')
    ) {
      warnings.push(
        `Skipping ${entry.Id}: missing or incomplete ranked counterfactuals`,
      );
      continue;
    }
    const xuid = /^xuid\((\d+)\)$/.exec(entry.Id)?.[1] ?? entry.Id;
    try {
      const esr = skillRankCombined(r, 'Expected');
      if (esr == null || !Number.isFinite(esr)) {
        throw new Error('non-finite ESR');
      }
      let fallbackModeMmr: number | null = null;
      const fallback = FALLBACK_CALIBRATIONS[args.gameType];
      if (fallback) {
        const onyx = c.TierCounterfactuals.Onyx;
        const diamond = c.TierCounterfactuals.Diamond;
        const self = c.SelfCounterfactuals;
        if (
          typeof onyx.Kills === 'number' &&
          typeof diamond.Kills === 'number' &&
          typeof onyx.Deaths === 'number' &&
          typeof diamond.Deaths === 'number' &&
          typeof self.Kills === 'number' &&
          typeof self.Deaths === 'number'
        ) {
          const killDenominator = onyx.Kills - diamond.Kills;
          const deathDenominator = onyx.Deaths - diamond.Deaths;
          if (killDenominator !== 0 && deathDenominator !== 0) {
            const k =
              1500 + (300 * (self.Kills - onyx.Kills)) / killDenominator;
            const d =
              1500 + (300 * (self.Deaths - onyx.Deaths)) / deathDenominator;
            // Match the training filter; never extrapolate outside it silently.
            if (k > -1000 && k < 4000 && d > -1000 && d < 4000) {
              const candidate =
                fallback[0] +
                (fallback[1] * (k - 1500)) / 300 +
                (fallback[2] * (d - 1500)) / 300;
              if (Number.isFinite(candidate)) fallbackModeMmr = candidate;
            }
          }
        }
      }
      internal.push({
        xuid,
        teamId: r.TeamId,
        teamMmr:
          r.TeamMmr === 'Infinity' ? Number.POSITIVE_INFINITY : r.TeamMmr,
        onyxKills:
          c.TierCounterfactuals.Onyx.Kills === 'NaN'
            ? Number.NaN
            : c.TierCounterfactuals.Onyx.Kills,
        expectedKills:
          c.SelfCounterfactuals.Kills === 'NaN'
            ? Number.NaN
            : c.SelfCounterfactuals.Kills,
        expectedDeaths:
          c.SelfCounterfactuals.Deaths === 'NaN'
            ? Number.NaN
            : c.SelfCounterfactuals.Deaths,
        esr,
        partySize: null,
        partyKey: null,
        estimatedModeMmr: null,
        modeMmrSkill: null,
        modeMmrMethod: null,
        fallbackModeMmr,
      });
    } catch (error) {
      warnings.push(`Skipping ${entry.Id}: ${String(error)}`);
    }
  }

  const teams: RecoveredTeam[] = [];
  const teamIds = [...new Set(internal.map((p) => p.teamId))];

  for (const teamId of teamIds) {
    const team = internal.filter((p) => p.teamId === teamId);
    if (
      team.length !== 4 ||
      entries.filter((entry) => entry.Result?.TeamId === teamId).length !== 4
    ) {
      warnings.push(
        `Team ${teamId} has ${team.length} usable players; party reconstruction assumes a complete four-player team.`,
      );
      continue;
    }
    const avgEsr = team.reduce((sum, p) => sum + p.esr, 0) / 4;
    const teamMmr = team[0].teamMmr;
    const gap = teamMmr - avgEsr;

    // Heuristic based on differences between Onyx reference curves; the
    // threshold and interpretation are not independently established.
    const sorted = [...team].sort((a, b) => a.onyxKills - b.onyxKills);
    const clusters: InternalPlayer[][] = [];
    for (const player of sorted) {
      const last = clusters[clusters.length - 1];
      if (
        last &&
        Math.abs(player.onyxKills - last[last.length - 1].onyxKills) < 0.02
      ) {
        last.push(player);
      } else {
        clusters.push([player]);
      }
    }
    const shape = clusters.map((group) => group.length).join(',');
    let configuration: PartyConfiguration = 'unknown';
    let method: RecoveredTeam['method'] = 'unresolved';
    let pairingsKnown = false;

    const assign = (
      group: InternalPlayer[],
      size: PartySize,
      key: string | null,
    ) => {
      group.forEach((p) => {
        p.partySize = size;
        p.partyKey = key;
      });
    };

    if (shape === '1,3') {
      configuration = 'solo+trio';
      method = 'tier-curves';
      pairingsKnown = true;
      assign(clusters[0], 1, `team${teamId}:solo:${clusters[0][0].xuid}`);
      assign(clusters[1], 3, `team${teamId}:trio`);
    } else if (shape === '2,2') {
      configuration = 'two-solos+duo';
      method = 'tier-curves';
      pairingsKnown = true;
      for (const player of clusters[0])
        assign([player], 1, `team${teamId}:solo:${player.xuid}`);
      assign(clusters[1], 2, `team${teamId}:duo`);
    } else if (shape === '4') {
      // Distinguish uniform reference curves via the team bonus in TeamMmr.
      // Medians of training-match gaps: 23 solo, 12 two-duo and 28 four-stack
      // teams. Roster party IDs are a proxy, and the distributions can overlap.
      const options = [
        { size: 1 as const, center: 0.08, config: 'four-solos' as const },
        { size: 2 as const, center: 14.0, config: 'two-duos' as const },
        { size: 4 as const, center: 29.99, config: 'four-stack' as const },
      ];
      const best = options.reduce((a, b) =>
        Math.abs(gap - a.center) <= Math.abs(gap - b.center) ? a : b,
      );
      if (Math.abs(gap - best.center) <= 6) {
        configuration = best.config;
        method = 'team-mmr-gap';
        pairingsKnown = best.size !== 2;
        if (best.size === 1) {
          for (const player of team)
            assign([player], 1, `team${teamId}:solo:${player.xuid}`);
        } else {
          // Even if the two-duo guess is correct, exact pairings are not inferred.
          assign(
            team,
            best.size,
            best.size === 4 ? `team${teamId}:four-stack` : null,
          );
        }
      }
    }

    if (configuration === 'unknown')
      warnings.push(
        `Team ${teamId}: unsupported/ambiguous counterfactual pattern (${shape}), gap ${gap.toFixed(2)}.`,
      );
    teams.push({
      teamId,
      configuration,
      teamMmr,
      averageEsr: avgEsr,
      teamMmrMinusAverageEsr: gap,
      pairingsKnown,
      method,
    });
  }

  for (const p of internal) {
    if (calibration && p.partySize !== null) {
      p.estimatedModeMmr =
        calibration.base +
        calibration.slope * ((p.esr - 1500) / 100) +
        PARTY_MMR_ADJUSTMENT[p.partySize];
      p.modeMmrMethod = 'party-aware';
    } else if (p.fallbackModeMmr !== null) {
      p.estimatedModeMmr = p.fallbackModeMmr;
      p.modeMmrMethod = 'counterfactual-fallback';
      warnings.push(
        `Player ${p.xuid}: using the lower-confidence Mode MMR fallback because party size was unresolved.`,
      );
    }
  }

  const skillCalibration = MODE_MMR_TO_SKILL_CALIBARTIONS[args.gameType];
  for (const p of internal) {
    if (p.estimatedModeMmr !== null && skillCalibration) {
      p.modeMmrSkill =
        p.estimatedModeMmr * skillCalibration.multiplier +
        skillCalibration.offset;
    }
  }

  const players: RecoveredPlayer[] = internal.map(
    ({ onyxKills: _k, teamMmr: _tm, fallbackModeMmr: _fallback, ...p }) => p,
  );
  return {
    players,
    teams,
    warnings,
  };
}
