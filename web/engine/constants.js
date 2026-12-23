const LANES = ['EXP', 'Jungle', 'Mid', 'Gold', 'Roam'];
const LANE_SHORT = ['EXP', 'JGL', 'MID', 'GOLD', 'ROAM'];
const LANE_IMG = {
  All: 'icons/lanes/lane_all.png', EXP: 'icons/lanes/lane_exp.png',
  Jungle: 'icons/lanes/lane_jungle.png', Mid: 'icons/lanes/lane_mid.png',
  Gold: 'icons/lanes/lane_gold.png', Roam: 'icons/lanes/lane_roam.png'
};
const CHART_COLORS = ['#56B4FF', '#F2C14E', '#F43F5E', '#A855F7', '#38BDF8', '#10B981'];
const RANK_BRACKETS = [
  { key: 'epic', label: 'Epic' },
  { key: 'legend', label: 'Legend' },
  { key: 'mythic', label: 'Mythic' },
  { key: 'mythical_honor', label: 'Honor' },
  { key: 'mythical_glory', label: 'Glory+' }
];
const THREAT_VECTORS = [
  { key: 'antiHeal', icon: 'droplet', label: 'Anti-Heal' },
  { key: 'tanks', icon: 'shield', label: 'Heavy Tanks' },
  { key: 'magicBurst', icon: 'wand-sparkles', label: 'Magic Burst' },
  { key: 'magicDps', icon: 'zap', label: 'Magic DPS' },
  { key: 'physBurst', icon: 'sword', label: 'Phys Dive' },
  { key: 'asBasic', icon: 'bow-arrow', label: 'Atk Speed' },
  { key: 'heavyCC', icon: 'snowflake', label: 'Heavy CC' },
  { key: 'suppress', icon: 'octagon-x', label: 'Suppression' }
];

const BOOTS_SLUGS = new Set(['swift-boots','tough-boots','warrior-boots','magic-boots','arcane-boots','demon-boots','rapid-boots']);
const LIFEBANE_SLUGS = new Set(['sea-halberd','glowing-wand','dominance-ice']);
const ARMOR_BUSTER_SLUGS = new Set(['malefic-gun','malefic-roar']);
const CRIT_CORE_SLUGS = new Set(['berserkers-fury','haass-claws','great-dragon-spear']);
const JUNGLE_BLESSINGS = [
  { slug: 'ice-retribution', name: 'Ice Retribution', desc: 'Steals Movement Speed on cast — best for Fighters & chasing Assassins.' },
  { slug: 'flame-retribution', name: 'Flame Retribution', desc: 'Steals Physical Attack & Magic Power — best for burst Assassins & scaling Junglers.' },
  { slug: 'bloody-retribution', name: 'Bloody Retribution', desc: 'Steals HP scaling with Extra HP — best for Tank Junglers.' }
];
const ROAM_BLESSINGS = [
  { slug: 'conceal', name: 'Conceal', desc: 'Active team camouflage + 40% Movement Speed for surprise engages.' },
  { slug: 'encourage', name: 'Encourage', desc: 'Passive +20 Hybrid Defense aura for nearby allies.' },
  { slug: 'favor', name: 'Favor', desc: 'Empowers your healing/shielding skills every 15s for the lowest-HP ally.' },
  { slug: 'dire-hit', name: 'Dire Hit', desc: 'Stacking movement speed burst + bonus True Damage on next hit.' }
];
const SPELL_DESCS = {
  flicker: 'Instant blink in target direction + brief Hybrid Defense boost. Universal playmaker & escape.',
  retribution: 'Required for Junglers — deals True Damage to creeps/objectives and unlocks Jungle Blessing.',
  inspire: 'Massive Attack Speed boost, ignores Physical Defense & heals per basic attack for 8 hits.',
  purify: 'Cleanses all debuffs (except Suppression) and grants 1.2s CC immunity + Movement Speed.',
  vengeance: '35% Damage Reduction for 3s while reflecting 35% of incoming damage back as Magic Damage.',
  flameshot: 'Long-range magic snipe that knocks back nearby enemies and deals scaling damage at distance.',
  execute: 'True Damage finisher scaling with enemy lost HP; resets 40% CD on kill.',
  sprint: 'Removes slows, grants slow immunity & massive decaying Movement Speed for 6s.',
  aegis: 'Grants an instant protective shield absorbing burst damage.',
  revitalize: 'Summons a Healing Spring restoring ally HP and boosting shield/regen effects.',
  petrify: 'Petrifies nearby enemies for 0.8s and slows them afterward — great for combo setups.',
  arrival: 'Teleports to an allied turret or minion with a burst of Movement Speed for split-pushing.'
};

const SAFE_1V2_GOLD = new Set(['brody','clint','beatrix','claude','melissa','harith','granger','moskov','karrie','bruno','wanwan','ixia','lunox','obsidia']);
const VULN_1V2_GOLD = new Set(['layla','miya','hanabi','lesley','popol-and-kupa']);
// Used only when a hero has no skill text; otherwise suppression is read from the skills themselves.
const SUPPRESS_HEROES = new Set(['franco','barats']);
// Which enemy threats each item is a real answer to.
const ITEM_ANSWERS = {
  'sea-halberd':['antiHeal'], 'glowing-wand':['antiHeal'], 'dominance-ice':['antiHeal'],
  'malefic-roar':['tanks'], 'malefic-gun':['tanks'], 'demon-hunter-sword':['tanks'], 'divine-glaive':['tanks'], 'genius-wand':['tanks'],
  'athenas-shield':['magicBurst'], 'rose-gold-meteor':['magicBurst'], 'radiant-armor':['magicDps'],
  'winter-crown':['physBurst','magicBurst'], 'wind-of-nature':['physBurst'], 'antique-cuirass':['physBurst'],
  'blade-armor':['asBasic'], 'chastise-pauldron':['asBasic'],
  'tough-boots':['heavyCC','magicBurst','magicDps'], 'warrior-boots':['physBurst','asBasic']
};
const ANSWER_REASON = {
  antiHeal:'cuts enemy healing and shields', tanks:'penetration vs tanky frontline', magicBurst:'survives magic burst',
  magicDps:'Magic Defense vs sustained magic damage', physBurst:'survives physical dive', asBasic:'answers basic-attack carries', heavyCC:'shortens crowd control'
};
// Words in a guide's flex note that show it was written for that threat.
const TRIGGER_WORDS = {
  antiHeal:/heal|sustain|regen|lifesteal|shield/i, tanks:/tank|front ?line|armor|defen[cs]e|high.hp|durable/i,
  magicBurst:/magic|mage|burst/i, magicDps:/magic|mage|burn|poke/i, physBurst:/assassin|\bdiv(?:e|er|ers|ing)\b|physical|burst/i,
  asBasic:/basic.attack|marksm[ae]n|attack.speed/i, heavyCC:/crowd control|\bcc\b|control|stun|lock|slow/i
};
const PATH_NAME_WORDS = {
  antiHeal:/heal/i, tanks:/tank|shred|penetrat|front/i, magicBurst:/magic|mage|burst.?(?:guard|surviv)|anti.?burst/i, magicDps:/magic|mage/i,
  physBurst:/dive|surviv|safe|defens|anti.?burst/i, asBasic:/anti.?(?:marksman|attack)/i, heavyCC:/\bcc\b|control|tenac/i
};
const ARMOR_ITEMS = new Set(['antique-cuirass','blade-armor','chastise-pauldron','dominance-ice','brute-force-breastplate','oracle']);
const MR_ITEMS = new Set(['athenas-shield','radiant-armor','dominance-ice','oracle','cursed-helmet']);
const MATCHUP_WEIGHT = { data: 3.0, guide: 2.2, est: 1.5 };
const HEAL_SHIELD_HEROES = new Set(['estes','angela','floryn','rafaela','mathilda','minotaur','diggie','lolita','uranus','esmeralda','yu-zhong','ruby','alice','alpha','thamuz','cici','fredrinn','hylos','alucard','balmond','terizla','lapu-lapu','dyrroth','khaleed','x-borg','lukas','suyou','kalea','gatotkaca','belerick','hanabi','freya']);
const MAGIC_DPS_HEROES = new Set(['change','chang-e','yve','zhask','kimmy','natan','harith','lunox','cyclops','valir','gord','zhuxin','alice','esmeralda','lylia','odette','julian','aamon']);
const MAGIC_BURST_HEROES = new Set(['eudora','kagura','kadita','aurora','pharsa','vale','vexana','novaria','xavier','cecilion','gusion','karina','selena','harley','joy','valentina','luo-yi','guinevere','silvanna']);
const GOLD_NON_MM_ALLOW = new Set(['harith','lunox','alice','ruby','bane','freya']);
const AS_BASIC_HEROES = new Set(['miya','moskov','claude','karrie','wanwan','melissa','hanabi','layla','bruno','natan','irithel','sun','argus','zilong','freya','masha','roger','aulus','ling','obsidia']);
