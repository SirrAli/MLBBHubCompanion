const LANES = ['EXP', 'Jungle', 'Mid', 'Gold', 'Roam'];
const LANE_SHORT = ['EXP', 'JGL', 'MID', 'GOLD', 'ROAM'];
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

const SAFE_1V2_GOLD = new Set(['brody','clint','beatrix','claude','melissa','harith','granger','moskov','karrie','bruno','wanwan','ixia','lunox','obsidia']);
const VULN_1V2_GOLD = new Set(['layla','miya','hanabi','lesley','popol-and-kupa']);
// Used only when a hero has no skill text; otherwise suppression is read from the skills themselves.
const SUPPRESS_HEROES = new Set(['franco','barats']);
// Which enemy threats each item is a real answer to.
const ITEM_ANSWERS = {
  'sea-halberd':['antiHeal'], 'glowing-wand':['antiHeal'], 'dominance-ice':['antiHeal'],
  'malefic-roar':['tanks'], 'malefic-gun':['tanks'], 'demon-hunter-sword':['tanks'], 'divine-glaive':['tanks'], 'genius-wand':['tanks'],
  'athenas-shield':['magicBurst'], 'rose-gold-meteor':['magicBurst','magicDps'], 'radiant-armor':['magicDps'],
  'winter-crown':['physBurst','magicBurst','asBasic'], 'wind-of-nature':['physBurst','asBasic'], 'antique-cuirass':['physBurst'],
  'blade-armor':['asBasic'], 'chastise-pauldron':['asBasic'],
  'tough-boots':['heavyCC','magicBurst','magicDps'], 'warrior-boots':['physBurst','asBasic']
};
// Good against a threat too, but bought for other reasons as well, so such an item is never idle.
const ITEM_HELPS = { 'blood-wings':['magicDps'], 'wishing-lantern':['tanks'] };
const ITEM_CHOICES = {};
Object.entries(ITEM_ANSWERS).forEach(([item, threats]) => threats.forEach(k => (ITEM_CHOICES[k] = ITEM_CHOICES[k] || []).push(item)));
Object.entries(ITEM_HELPS).forEach(([item, threats]) => threats.forEach(k => ITEM_CHOICES[k].push(item)));
/** The threats an item is good against. */
const answersOf = slug => ITEM_ANSWERS[slug] || ITEM_HELPS[slug] || [];
const ANSWER_REASON = {
  antiHeal:'cuts enemy healing and shields', tanks:'gets through their defense', magicBurst:'survives magic burst',
  magicDps:'Magic Defense against sustained damage', physBurst:'survives physical dive', asBasic:'answers basic-attack carries', heavyCC:'shortens crowd control'
};
// Where the item does something else than the line above says.
const ITEM_REASON = { 'rose-gold-meteor': 'a shield when you drop low, against magic damage', 'blood-wings': 'a shield that comes back, against magic damage', 'wishing-lantern': 'hits for a share of their HP',
  'demon-hunter-sword': 'basic attacks take a share of their HP' };
const ANSWER_SHORT = {
  antiHeal:'vs healing', tanks:'vs tanks', magicBurst:'vs magic burst', magicDps:'vs magic damage',
  physBurst:'vs dive', asBasic:'vs basic attacks', heavyCC:'vs crowd control'
};
const PATH_NAME_WORDS = {
  antiHeal:/heal/i, tanks:/tank|shred|penetrat|front/i, magicBurst:/magic|mage|burst.?(?:guard|surviv)|anti.?burst/i, magicDps:/magic|mage/i,
  physBurst:/dive|surviv|safe|defens|anti.?burst/i, asBasic:/anti.?(?:marksman|attack)/i, heavyCC:/\bcc\b|control|tenac/i
};
const HEAL_SHIELD_HEROES = new Set(['estes','angela','floryn','rafaela','mathilda','minotaur','diggie','lolita','uranus','esmeralda','yu-zhong','ruby','alice','alpha','thamuz','cici','fredrinn','hylos','alucard','balmond','terizla','lapu-lapu','dyrroth','khaleed','x-borg','lukas','suyou','kalea','gatotkaca','belerick','hanabi','freya']);
// Magic damage that keeps coming (Radiant Armor) or lands at once (Athena's Shield). A hero in both counts as the first.
const MAGIC_DPS_HEROES = new Set(['change','chang-e','yve','zhask','kimmy','natan','harith','cyclops','valir','gord','zhuxin','alice','esmeralda','lylia','odette','julian','harley','joy','guinevere','silvanna','edith']);
const MAGIC_BURST_HEROES = new Set(['eudora','kagura','kadita','aurora','pharsa','vale','vexana','novaria','xavier','cecilion','gusion','karina','selena','valentina','luo-yi','aamon','lunox','bane','faramis','nana']);
const GOLD_NON_MM_ALLOW = new Set(['harith','lunox','alice','ruby','bane','freya']);
const AS_BASIC_HEROES = new Set(['miya','moskov','claude','karrie','wanwan','melissa','hanabi','layla','bruno','natan','irithel','sun','argus','zilong','freya','masha','roger','aulus','ling','obsidia']);
// Marksmen whose skills do the damage: slower attacks hardly stop them. In MPL games teams buy Chastise Pauldron
// against Clint in 22% and Brody in 37%, against 70-92% for the marksmen above.
const SKILL_MARKSMEN = new Set(['brody','clint','granger','yi-sun-shin']);
// Weaker estimates still count in the score but are too unsure to show as a reason.
const EST_SHOWN = 0.5;
