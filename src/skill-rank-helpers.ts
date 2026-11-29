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
  if (Object.keys(counterFactuals).length === 0) {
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

  return (
    ((value - divisionValues.lower) /
      (divisionValues.upper - divisionValues.lower)) *
      (divisionMMRs.upper - divisionMMRs.lower) +
    divisionMMRs.lower
  );
}

export function isValidCounterfactual(
  counterFactuals: MatchSkill<1 | 0>['Counterfactuals'],
  stat: 'Kills' | 'Deaths',
): counterFactuals is MatchSkill<0>['Counterfactuals'] {
  if (
    !counterFactuals ||
    Object.values(counterFactuals.TierCounterfactuals).some(
      (v) => v[stat] === 'NaN',
    )
  ) {
    return false;
  }

  if (
    typeof counterFactuals.SelfCounterfactuals[stat] === 'number' &&
    counterFactuals.SelfCounterfactuals[stat] < 0
  ) {
    return false;
  }
  return true;
}

export function isValidStatPerformance(
  statPerformances: MatchSkill<1 | 0>['StatPerformances'],
): statPerformances is Exclude<typeof statPerformances, {}> {
  return 'Kills' in statPerformances && 'Deaths' in statPerformances;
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
    typeof skill.StatPerformances[stat][expectedOrCount] === 'number'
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
  if (killSkillRank != null && !Number.isNaN(killSkillRank)) {
    values.push(killSkillRank);
  }

  const deathSkillRank = skillRank(skill, 'Deaths', expectedOrCount);
  if (deathSkillRank != null && !Number.isNaN(deathSkillRank)) {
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
 * The MMR conversion and party classifier are empirical fits, NOT a leaked
 * Halo implementation. Calibrated on the user's November 2026 matched samples.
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
  partySize: PartySize | null;
  /** Same key means known same party. Null means pairing cannot be established. */
  partyKey: string | null;
  estimatedModeMmr: number | null;
  modeMmrSkill: number | null;
};

export type RecoveredTeam = {
  teamId: number;
  configuration: PartyConfiguration;
  teamMmr: number;
  averageEsr: number;
  teamMmrMinusAverageEsr: number;
  pairingsKnown: boolean;
  method: 'tier-curves' | 'team-mmr-gap' | 'unresolved';
};

export type RecoveryResult = {
  players: RecoveredPlayer[];
  teams: RecoveredTeam[];
  /** Modes with only one calibration match are exploratory. */
  calibration: 'held-out-validated' | 'single-match-fit' | 'unsupported';
  warnings: string[];
};

// MMR ≈ base + slope * (ESR - 1500)/100 + adjustment[party size]
// "held-out-validated" modes have >=2 calibration matches.
const ESR_TO_MODE_MMR_CALIBRATIONS: Record<
  GameType,
  {
    base: number;
    slope: number;
    quality: 'held-out-validated' | 'single-match-fit';
  }
> = {
  [GameType.RankedSlayer]: {
    // Ranked:Slayer
    base: 11.53732259,
    slope: 0.96095167,
    quality: 'held-out-validated',
  },
  [GameType.RankedStrongholds]: {
    // 'Ranked:Strongholds'
    base: 17.70745456,
    slope: 1.19159985,
    quality: 'held-out-validated',
  },
  [GameType.RankedKingOfTheHill]: {
    // Ranked:King of the Hill
    base: 15.26255386,
    slope: 1.26311538,
    quality: 'held-out-validated',
  },
  [GameType.RankedCtf3Captures]: {
    // Ranked:CTF 3 Captures
    base: 17.58872186,
    slope: 1.23676069,
    quality: 'held-out-validated',
  },
  [GameType.RankedCtf5Captures]: {
    // Ranked:CTF 5 Captures
    base: 17.63826524,
    slope: 1.22258162,
    quality: 'single-match-fit',
  },
  [GameType.RankedOddball]: {
    // Ranked:Oddball
    base: 15.85831397,
    slope: 1.35861769,
    quality: 'single-match-fit',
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
    multiplier: 103.70052,
    offset: 322.85511,
  },
  [GameType.RankedStrongholds]: {
    multiplier: 80.83507,
    offset: 83.97092,
  },
  [GameType.RankedKingOfTheHill]: {
    multiplier: 79.63521,
    offset: 298.33345,
  },
  [GameType.RankedCtf3Captures]: {
    multiplier: 81.2413,
    offset: 88.52571,
  },
  [GameType.RankedCtf5Captures]: {
    multiplier: 79.18595,
    offset: 124.58249,
  },
  [GameType.RankedOddball]: {
    multiplier: 73.74086,
    offset: 348.05143,
  },
};

const PARTY_MMR_ADJUSTMENT: Record<PartySize, number> = {
  1: -0.197744,
  2: 0,
  3: 0.06816,
  4: 0.086083,
};

type InternalPlayer = RecoveredPlayer & { onyxKills: number; teamMmr: number };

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
  if (!calibration)
    warnings.push(
      `Unsupported game type '${args.gameType}': party information may still be recovered, but Mode MMR cannot.`,
    );
  else if (calibration.quality === 'single-match-fit')
    warnings.push(
      `${args.gameType} has only one calibration match; Mode MMR estimates are experimental.`,
    );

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
      });
    } catch (error) {
      warnings.push(`Skipping ${entry.Id}: ${String(error)}`);
    }
  }

  const teams: RecoveredTeam[] = [];
  const teamIds = [...new Set(internal.map((p) => p.teamId))];

  for (const teamId of teamIds) {
    const team = internal.filter((p) => p.teamId === teamId);
    if (team.length !== 4) {
      warnings.push(
        `Team ${teamId} has ${team.length} usable players; party reconstruction assumes a complete four-player team.`,
      );
      continue;
    }
    const avgEsr = team.reduce((sum, p) => sum + p.esr, 0) / 4;
    const teamMmr = team[0].teamMmr;
    const gap = teamMmr - avgEsr;

    // Separate nearly identical Onyx reference curves. In the sample,
    // same-party-size curves differed <0.002 kills; different groups >0.23.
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
      // Expected gaps in this sample: 4 solos ~0, 2 duos ~17.4,
      // 4-stack ~26.1. These are heuristics, not documented Halo constants.
      const options = [
        { size: 1 as const, center: 0, config: 'four-solos' as const },
        { size: 2 as const, center: 17.4, config: 'two-duos' as const },
        { size: 4 as const, center: 26.1, config: 'four-stack' as const },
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
          // Two duos: size is recoverable, exact pairings are not.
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
      p.modeMmrSkill =
        p.estimatedModeMmr *
          MODE_MMR_TO_SKILL_CALIBARTIONS[args.gameType].multiplier +
        MODE_MMR_TO_SKILL_CALIBARTIONS[args.gameType].offset;
    }
  }

  const players: RecoveredPlayer[] = internal.map(
    ({ onyxKills: _k, teamMmr: _tm, ...p }) => p,
  );
  return {
    players,
    teams,
    calibration: calibration?.quality ?? 'unsupported',
    warnings,
  };
}
