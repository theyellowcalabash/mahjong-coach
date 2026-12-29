import type { Rig } from '../engine/game.ts';
import { KNIT, ORPHANS, PAIRS, STD } from '../engine/needs.ts';
import type { T } from './i18n.ts';
import { L } from './i18n.ts';

export type Block =
  | { p: T } | { h: T } | { list: T[] }
  | { rows: { g: string[]; cap: T }[] }
  | { figure: 'table' | 'payment' | 'risk' };
export interface Lesson { id: string; title: T; intro: T; blocks: Block[]; }
export interface Level { id: string; name: T; tag: T; shapes: number; rig?: Rig; lessons: Lesson[]; optional?: boolean; practice: T; }

export const LEVELS: Level[] = [
  {
    id: 'basic', shapes: STD,
    name: L('The basic game', '基本玩法'),
    tag: L('Tiles, turns, claims and the standard win', '认牌、行牌、吃碰杠与基本和牌'),
    practice: L('Play a full hand against three bots. Any four sets and a pair wins.', '与三位电脑玩家打一盘，凑成四副一对即可和牌。'),
    lessons: [
      {
        id: 'tiles', title: L('Meet the tiles', '认识麻将牌'),
        intro: L('A set has 34 different tiles and four copies of each, 136 in all.', '一副麻将有 34 种牌，每种 4 张，共 136 张。'),
        blocks: [
          { h: L('Three suits, numbered 1 to 9', '三种花色，序数一至九') },
          { rows: [
            { g: ['123456789m'], cap: L('{characters}: the top character is the number.', '{characters}：上方的汉字是序数。') },
            { g: ['123456789p'], cap: L('{dots}: count the circles.', '{dots}：数圆圈的个数。') },
            { g: ['123456789s'], cap: L('{bamboo}: count the sticks. The 1 is a bird.', '{bamboo}：数竹节的个数，一条画的是鸟。') },
          ] },
          { h: L('Seven honors, with no numbers', '七种字牌，没有序数') },
          { rows: [
            { g: ['ESWN'], cap: L('{^wind|s}: East, South, West, North.', '{wind}：东、南、西、北。') },
            { g: ['CFP'], cap: L('{^dragon|s}: Red, Green, White.', '{dragon}：中、发、白。') },
          ] },
          { p: L('{^honor|s} never form runs, because East, South and West are not “consecutive”.', '{honor}没有先后次序，东南西不能当作顺子。') },
          { p: L('A full national standard set also has eight {flower|s}. They only matter for scoring, so you will meet them in the betting module.', '国标用牌还有 8 张{flower}，只影响计分，在“计番与输赢”单元再介绍。') },
        ],
      },
      {
        id: 'shape', title: L('The winning shape', '和牌的牌型'),
        intro: L('The goal is 14 tiles arranged as four sets and one pair.', '目标是用 14 张牌组成四副牌加一对将。'),
        blocks: [
          { rows: [
            { g: ['345p'], cap: L('A {run}: three consecutive numbers in one suit.', '{run}：同一花色三张相连的牌。') },
            { g: ['777s'], cap: L('A {triplet}: three identical tiles.', '{triplet}：三张相同的牌。') },
            { g: ['EE'], cap: L('The {eyes}: two identical tiles. You need exactly one.', '{eyes}：两张相同的牌，有且只有一对。') },
          ] },
          { h: L('A complete hand', '一手完整的和牌') },
          { rows: [{ g: ['234m', '678m', '345p', '777s', 'EE'], cap: L('Three runs, one triplet and a pair. Any mix of runs and triplets works.', '三副顺子、一副刻子和一对将。顺子与刻子可以任意搭配。') }] },
          { h: L('What does not count', '不能成副的组合') },
          { list: [
            L('Runs cannot mix suits: [3m] [4p] [5s] is nothing.', '顺子不能跨花色：[3m] [4p] [5s] 不成副。'),
            L('Runs do not wrap around: [8s] [9s] [1s] is nothing.', '顺子不能循环：[8s] [9s] [1s] 不成副。'),
            L('A run is always three tiles. [1p] [2p] [3p] [4p] is one run plus a loose tile.', '顺子固定三张。[1p] [2p] [3p] [4p] 是一副顺子加一张散牌。'),
          ] },
        ],
      },
      {
        id: 'turn', title: L('How a hand is played', '一盘牌的过程'),
        intro: L('Everyone starts with 13 tiles. On your turn you draw one and throw one.', '每人起手 13 张，轮到自己时摸一张、打一张。'),
        blocks: [
          { figure: 'table' },
          { list: [
            L('The {dealer} sits East and goes first. Turns pass to the right: East, South, West, North.', '{dealer}坐东先行，随后按东、南、西、北的顺序轮流。'),
            L('Draw from the {wall}, so you hold 14 tiles. If they form a winning hand, you may {hu}.', '从{wall}摸一张，此时手中 14 张。如果已成和牌牌型，就可以{hu}。'),
            L('Otherwise {dapai} one tile face up. You are back to 13.', '否则{dapai}，打出的牌正面朝上，手牌回到 13 张。'),
            L('If nobody claims it, the next player draws.', '没有人要这张牌，就轮到下一家摸牌。'),
          ] },
          { p: L('If the wall runs out before anyone wins, the hand is a {huangpai}: nobody wins and nothing is paid.', '牌墙摸完仍无人和牌，就是{huangpai}，没有输赢。') },
          { p: L('In the national standard the {dealer} changes after every hand, whoever won. Four hands make one round.', '国标每盘结束后都要轮换{dealer}，不论谁和牌。四盘为一圈。') },
        ],
      },
      {
        id: 'claims', title: L('Taking a discard', '吃、碰、杠'),
        intro: L('A tile someone else throws can complete your set. You must show that set and leave it on the table.', '别人打出的牌可以用来凑成一副，凑成后要亮在桌面上。'),
        blocks: [
          { rows: [
            { g: ['4p', '56p'], cap: L('{^chow}: take a tile to finish a run. Only from the {shangjia}.', '{chow}：凑成顺子，只能吃{shangjia}打出的牌。') },
            { g: ['8s', '88s'], cap: L('{^pung}: take a tile to finish a triplet. From anyone.', '{pung}：凑成刻子，任何一家打出的都可以。') },
            { g: ['W', 'WWW'], cap: L('{^kong}: take the fourth copy. From anyone. Then draw a replacement tile.', '{kong}：凑成四张相同的牌，任何一家打出的都可以，杠后补一张牌。') },
          ] },
          { list: [
            L('After a {chow} or {pung} you do not draw. You just {dapai}, and play continues from you.', '{chow}、{pung}之后不摸牌，直接{dapai}，然后从你的下家继续。'),
            L('If two players want the same tile, a win comes first, then a {pung} or {kong}, then a {chow}.', '多人要同一张牌时，和牌最优先，其次是{pung}、{kong}，最后是{chow}。'),
            L('If two players can win on it, the one whose turn would come first takes it.', '两家都能和这张牌时，按行牌顺序，离打牌者近的一家和。'),
          ] },
          { h: L('Kongs you draw yourself', '自己摸到的杠') },
          { p: L('Hold all four copies and you may declare a {concealedKong} on your turn. If you already have an exposed {pung} and draw the fourth copy, you may add it. Another player can win on that added tile: {robbingTheKong}.', '自己摸齐四张，轮到自己时可以开{concealedKong}。已经碰出的刻子，摸到第四张时可以加杠；这张加杠的牌可能被别人和走，叫{robbingTheKong}。') },
          { p: L('Claiming is faster but not always better. It locks tiles in place, and some of the hands you will learn later forbid it.', '吃碰能加快速度，但并非总是更好：牌组会固定下来，而且后面要学的一些牌型不允许吃碰。') },
        ],
      },
      {
        id: 'winning', title: L('Ready to win', '听牌与和牌'),
        intro: L('When one more tile would complete your hand, you are {ting}.', '只差一张牌就能和，叫{ting}。'),
        blocks: [
          { p: L('Win on your own draw and it is a {zimo}. Win on someone’s discard and it is a {dianhu}. A win can take a tile from any player, even if the missing piece is a run.', '自己摸到叫{zimo}，和别人打出的牌叫{dianhu}。和牌时可以要任何一家的牌，即使缺的是顺子。') },
          { h: L('Some waits are much better than others', '听牌有好有坏') },
          { rows: [
            { g: ['45s'], cap: L('Two-sided: [3s] or [6s], up to 8 tiles.', '两面：听 [3s] [6s]，最多 8 张。') },
            { g: ['77m', '22p'], cap: L('Two pairs: [7m] or [2p], up to 4 tiles.', '对倒：听 [7m] [2p]，最多 4 张。') },
            { g: ['35p'], cap: L('{^closedWait}: only [4p], up to 4 tiles.', '{closedWait}：只听 [4p]，最多 4 张。') },
            { g: ['12m'], cap: L('{^edgeWait}: only [3m], up to 4 tiles.', '{edgeWait}：只听 [3m]，最多 4 张。') },
            { g: ['9s'], cap: L('{^singleWait}: only [9s] for the pair, up to 3 tiles.', '{singleWait}：只听 [9s] 作将，最多 3 张。') },
          ] },
          { p: L('“Up to” matters. Subtract the copies you hold and the ones already on the table.', '注意是“最多”：要减去自己手里和桌面上已经出现的张数。') },
        ],
      },
      {
        id: 'choosing', title: L('Choosing a discard', '该打哪一张'),
        intro: L('Good discards keep you close to winning and leave as many helpful tiles as possible.', '好的打法是既不退步，又让能用上的进张尽量多。'),
        blocks: [
          { list: [
            L('**Find your sets first.** Leave finished runs and triplets alone.', '**先找出已成的副子。**完整的顺子和刻子不要拆。'),
            L('**Throw lone tiles.** A single {honor} can only become a pair or triplet. Lone 1s and 9s are next.', '**先打孤张。**单张{honor}只能成对或成刻，最难利用，其次是孤立的一、九。'),
            L('**Keep the middle.** A lone 5 can join 3, 4, 6 or 7. A lone 9 can only join 7 or 8.', '**留中间张。**孤张 5 能与 3、4、6、7 搭上，孤张 9 只能搭 7、8。'),
            L('**Prefer two-sided partial sets.** [4s] [5s] accepts eight tiles, while [4s] [6s] accepts four.', '**优先保留两面搭子。**[4s] [5s] 有 8 张进张，[4s] [6s] 只有 4 张。'),
          ] },
          { rows: [{ g: ['234m', '567p', '78p', '44s', '69s', 'E', 'P'], cap: L('Here [E] or [P] goes first. Neither connects with anything.', '这手牌先打 [E] 或 [P]，它们和别的牌都没有联系。') }] },
          { p: L('During a game, **Hint** points you in the right direction and **Best move** shows the tile, the alternatives and the reason.', '对局时，**提示**会给出思路，**最佳打法**会显示具体打哪张、其他选择以及理由。') },
        ],
      },
    ],
  },
  {
    id: 'pairs', shapes: STD | PAIRS, rig: 'pairs',
    name: L('{sevenPairs}', '{sevenPairs}'),
    tag: L('Seven pairs instead of four sets', '用七个对子代替四副一将'),
    practice: L('Your starting hand is arranged to hold several pairs. Try to finish {sevenPairs}.', '起手牌已安排了几个对子，试着做成{sevenPairs}。'),
    lessons: [{
      id: 'pairs', title: L('{sevenPairs}', '{sevenPairs}'),
      intro: L('A second way to win: 14 tiles that make seven pairs. Worth 24 {fan}.', '另一种和牌方式：14 张牌组成七个对子，计 24 {fan}。'),
      blocks: [
        { rows: [{ g: ['22m', '55m', '99m', '33p', '88s', 'SS', 'CC'], cap: L('Any seven pairs will do. Suits and numbers do not matter.', '任意七个对子即可，花色和序数不限。') }] },
        { list: [
          L('You cannot claim anything along the way. The only discard you may take is the last one, to win.', '途中不能吃、碰、杠，只有最后一张可以和别人打出的牌。'),
          L('You are always waiting for one kind of tile, with at most three copies left.', '听牌时永远只听一种牌，最多还剩三张。'),
          L('Four identical tiles count as two pairs, as long as you have not declared a {kong}. That also earns {tileHog}.', '四张相同的牌只要没有开杠，就算两个对子，并可加计{tileHog}。'),
        ] },
        { h: L('When to go for it', '什么时候做七对') },
        { p: L('With five pairs you are two tiles away, usually closer than any four-set plan. With three or fewer, build sets.', '有五个对子时只差两张，通常比做四副牌更近。只有三个或更少时，还是凑副子好。') },
        { p: L('Keep single tiles that are hard for others to use, such as {honor|s} and 1s and 9s. Opponents throw them more freely, which helps when you are waiting.', '单张尽量留别人用不上的牌，例如{honor}和一、九，别人更容易打出来，听牌时更有利。') },
      ],
    }],
  },
  {
    id: 'orphans', shapes: STD | PAIRS | ORPHANS, rig: 'orphans',
    name: L('{thirteenOrphans}', '{thirteenOrphans}'),
    tag: L('One of every 1, 9 and honor', '一、九和字牌各一张'),
    practice: L('Your starting hand holds many of the thirteen tiles. Collect the rest.', '起手牌已有不少幺九牌，把剩下的凑齐。'),
    lessons: [{
      id: 'orphans', title: L('{thirteenOrphans}', '{thirteenOrphans}'),
      intro: L('Thirteen different tiles that nobody else wants, plus a copy of any one of them. Worth 88 {fan}, the maximum.', '十三种别人不爱要的牌各一张，再加其中任意一张成对，计 88 {fan}，是最高番值。'),
      blocks: [
        { rows: [{ g: ['19m', '19p', '19s', 'ESWN', 'CFP'], cap: L('The thirteen: every 1, every 9 and all seven {honor|s}. Double any one of them to win.', '十三种牌：三色的一、九和七种{honor}，其中任意一种再多一张即和。') }] },
        { h: L('Two ways to wait', '两种听牌') },
        { list: [
          L('Hold all thirteen with no pair and you wait on **all thirteen kinds**, up to 39 tiles.', '十三种各一张、没有对子时，**十三种牌都能和**，最多 39 张。'),
          L('Hold twelve kinds with a pair and you wait only for the missing one, up to 4 tiles.', '有对子但缺一种时，只听所缺的那一种，最多 4 张。'),
        ] },
        { h: L('When to go for it', '什么时候做十三幺') },
        { p: L('Count the different kinds in your starting hand. With nine or more it is worth a try. With seven or fewer, play a normal hand.', '数一数起手有几种幺九牌。有九种以上值得一试，七种以下就正常打。') },
        { p: L('If all four copies of a kind you need are already on the table, the hand is dead. Check before you commit.', '如果所缺的某种牌四张都已出现，这手牌就做不成了，动手前先看清桌面。') },
      ],
    }],
  },
  {
    id: 'nine', shapes: STD | PAIRS | ORPHANS, rig: 'nine',
    name: L('{nineGates}', '{nineGates}'),
    tag: L('1112345678999: a nine-tile wait', '1112345678999，听九张'),
    practice: L('Your starting hand is mostly one suit. Build 1112345678999 without claiming.', '起手牌大多是同一花色，不要吃碰，组成 1112345678999。'),
    lessons: [{
      id: 'nine', title: L('{nineGates}', '{nineGates}'),
      intro: L('Hold 1112345678999 in one suit and every tile of that suit wins. Worth 88 {fan}.', '同一花色持有 1112345678999，该花色任何一张都能和，计 88 {fan}。'),
      blocks: [
        { rows: [{ g: ['1112345678999p'], cap: L('Thirteen tiles, waiting on all nine numbers.', '十三张牌，九种序数全都能和。') }] },
        { h: L('Why every number works', '为什么每一张都能和') },
        { rows: [
          { g: ['11p', '123p', '456p', '789p', '999p'], cap: L('Draw [1p]: the 1s give a pair and a run.', '摸 [1p]：一饼分成将和顺子。') },
          { g: ['111p', '22p', '345p', '678p', '999p'], cap: L('Draw [2p]: it becomes the pair.', '摸 [2p]：二饼作将。') },
          { g: ['111p', '234p', '55p', '678p', '999p'], cap: L('Draw [5p]: it becomes the pair.', '摸 [5p]：五饼作将。') },
        ] },
        { p: L('It is still four sets and a pair, so you already know how to win with it. What is special is the value and the wait.', '它本身仍是四副一将，你早已会和。特别之处在于番值和听牌的宽度。') },
        { list: [
          L('The thirteen tiles must be exactly this pattern **before** the winning tile arrives. Otherwise it scores as a {fullFlush}, 24 {fan}.', '必须在和牌**之前**十三张就是这个组合，否则只能计{fullFlush} 24 {fan}。'),
          L('You cannot {chow}, {pung} or {kong}. One claim and the pattern is gone.', '不能{chow}、{pung}、{kong}，一旦动手牌型就没有了。'),
        ] },
        { h: L('When to go for it', '什么时候做九莲宝灯') },
        { p: L('Almost never on purpose. Aim for a concealed {fullFlush}, and if you end up holding three 1s and three 9s, look for this.', '几乎不会刻意去做。先朝门前的{fullFlush}发展，如果恰好有三张一和三张九，再考虑它。') },
      ],
    }],
  },
  {
    id: 'unconnected', shapes: STD | PAIRS | ORPHANS | KNIT, rig: 'unconnected',
    name: L('{shisanbukao}', '{shisanbukao}'),
    tag: L('Fourteen tiles that never touch', '十四张互不相连的牌'),
    practice: L('Your starting hand already fits a 147-258-369 pattern. Fill it in with no pairs.', '起手牌已大致符合 147、258、369 组合，继续凑单张，不要对子。'),
    lessons: [{
      id: 'unconnected', title: L('{shisanbukao}', '{shisanbukao}'),
      intro: L('A win made of 14 single tiles that do not connect. The national standard calls it {lesserHonorsKnitted} and gives it 12 {fan}.', '用 14 张互不相连的单牌和牌。国标的正式名称是{lesserHonorsKnitted}，计 12 {fan}。'),
      blocks: [
        { h: L('The pattern', '牌的组成') },
        { p: L('Give each suit a different one of these groups: 1-4-7, 2-5-8, 3-6-9. That makes nine number tiles. Add the seven {honor|s} for a pool of sixteen, and win with any fourteen of them.', '三种花色分别取 147、258、369 中不同的一组，共九张序数牌，再加七种{honor}，一共十六张，凑齐其中任意十四张即和。') },
        { rows: [{ g: ['147m', '28p', '369s', 'ESWN', 'CF'], cap: L('Eight numbers and six {honor|s}. No pair and no sets.', '八张序数牌加六张{honor}，没有对子，也没有成副的牌。') }] },
        { list: [
          L('Any suit can take any group, but no two suits may share one.', '哪种花色配哪一组都可以，但两种花色不能用同一组。'),
          L('Every tile must be different. A pair is a wasted tile.', '每张牌都不能重复，对子就是多余的牌。'),
          L('No claims, except the final discard to win.', '不能吃碰杠，只有最后一张可以和别人打出的牌。'),
        ] },
        { h: L('Two upgrades', '两种升级') },
        { rows: [
          { g: ['14m', '258p', '36s', 'ESWNCFP'], cap: L('With all seven {honor|s} it becomes {greaterHonorsKnitted}, 24 {fan}.', '七种{honor}齐全，成为{greaterHonorsKnitted}，计 24 {fan}。') },
          { g: ['147m', '258p', '369s', 'ESW', 'CF'], cap: L('With all nine numbers, add {knittedStraight}: 12 + 12 = 24 {fan}.', '九张序数牌齐全，可加计{knittedStraight}：12 + 12 = 24 {fan}。') },
        ] },
        { p: L('{^knittedStraight} also works on its own: the nine knitted tiles plus one ordinary set and a pair.', '{knittedStraight}也可以单独和牌：九张组合龙加一副普通牌和一对将。') },
        { h: L('Local rules differ', '各地规则不同') },
        { p: L('“{shisanbukao}” is a popular name rather than an official one. Some regional games only ask that tiles in a suit be at least three apart. This app follows the national standard.', '“{shisanbukao}”是俗称，不是正式番种名。有些地方只要求同花色的牌互相不搭即可。本应用采用国标的规定。') },
        { h: L('When to go for it', '什么时候做') },
        { p: L('A terrible starting hand is exactly when to look for it. With nine or more fitting tiles, go.', '起手牌特别散的时候正好考虑它。有九张以上合用就可以做。') },
      ],
    }],
  },
  {
    id: 'betting', shapes: STD | PAIRS | ORPHANS | KNIT, optional: true,
    name: L('Scoring and betting', '计番与输赢'),
    tag: L('What a hand is worth, and who pays', '一手牌值多少，谁来付'),
    practice: L('Play with the official rules: {flower|s}, the 8 {fan} minimum and play chips.', '按正式规则打一盘：有{flower}、8 {fan}起和、用筹码结算。'),
    lessons: [
      {
        id: 'scoring', title: L('What a hand is worth', '一手牌值多少'),
        intro: L('The national standard lists 81 scoring patterns, from 1 to 88 {fan}. Add up every pattern your hand contains.', '国标共有 81 个番种，从 1 番到 88 番。把一手牌中包含的番种累加起来。'),
        blocks: [
          { h: L('Adding up a hand', '算一手牌') },
          { rows: [{ g: ['234m', '234p', '234s', '678p', '55s'], cap: L('{mixedTripleChow} 8, {allChows} 2, {allSimples} 2. Won on a discard with no claims, {concealedHand} adds 2: 14 {fan}.', '{mixedTripleChow} 8、{allChows} 2、{allSimples} 2，门前点和再加{concealedHand} 2，共 14 {fan}。') }] },
          { h: L('Patterns worth knowing first', '最先要认识的番种') },
          { rows: [
            { g: ['345m', '345p', '345s'], cap: L('{mixedTripleChow}: 8', '{mixedTripleChow}：8 番') },
            { g: ['123m', '456p', '789s'], cap: L('{mixedStraight}: 8', '{mixedStraight}：8 番') },
            { g: ['123s', '456s', '789s'], cap: L('{pureStraight}: 16', '{pureStraight}：16 番') },
            { g: ['234p', '345p', '456p'], cap: L('{pureShiftedChows}: 16', '{pureShiftedChows}：16 番') },
            { g: ['222m', '888m', '555p', 'EEE', '99s'], cap: L('{allPungs}: 6', '{allPungs}：6 番') },
            { g: ['123m', '789m', 'SSS', 'PPP', '44m'], cap: L('{halfFlush}: 6 (and {dragonPung} 2)', '{halfFlush}：6 番（另计{dragonPung} 2）') },
          ] },
          { h: L('Do not count the same thing twice', '不要重复计番') },
          { list: [
            L('A pattern that is always present inside a bigger one is not added. {^fullFlush} never adds {noHonors}.', '大番种必然包含的小番种不再计。例如{fullFlush}不再计{noHonors}。'),
            L('Once three sets form a pattern, a fourth set may combine with only one of them.', '三副牌已组成番种后，第四副只能再与其中一副组合一次。'),
            L('If the tiles can be read two ways, take the reading that scores more.', '同一手牌有两种拆法时，取番值高的一种。'),
          ] },
          { p: L('{^flower|s} add 1 each after you win. The **Reference** tab lists all 81 patterns.', '{flower}在和牌后每张加 1 番。**查阅**页列有全部 81 个番种。') },
        ],
      },
      {
        id: 'minimum', title: L('The 8 fan rule', '八番起和'),
        intro: L('A complete hand is not enough. It must be worth at least 8 {fan} before {flower|s}, or you may not win.', '光凑成牌型还不够，不计{flower}至少要有 8 {fan}才能和牌。'),
        blocks: [
          { p: L('This changes how you play. Pick a scoring goal early, and let it decide what to keep.', '这会改变你的打法：要尽早选定一个番种作目标，再决定留什么牌。') },
          { h: L('Reliable ways to reach 8', '凑够 8 番的常用方法') },
          { list: [
            L('One 8-point run pattern: {mixedTripleChow} or {mixedStraight}. Claims are fine.', '一个 8 番的顺子番种：{mixedTripleChow}或{mixedStraight}，可以吃碰。'),
            L('A 6 plus small extras: {allPungs}, {halfFlush}, {allTypes} or {mixedShiftedChows}, with a {dragonPung} or {allChows}.', '一个 6 番加小番：{allPungs}、{halfFlush}、{allTypes}或{mixedShiftedChows}，再加{dragonPung}或{allChows}等。'),
            L('One big pattern: {pureStraight}, {pureShiftedChows}, {sevenPairs}.', '一个大番种：{pureStraight}、{pureShiftedChows}、{sevenPairs}。'),
            L('Many small ones in a concealed hand: {concealedHand} 2 + {allChows} 2 + {allSimples} 2 + {mixedDoubleChow} 1 + {shortStraight} 1 = 8.', '门前清累积小番：{concealedHand} 2 + {allChows} 2 + {allSimples} 2 + {mixedDoubleChow} 1 + {shortStraight} 1 = 8。'),
          ] },
          { p: L('Careless claims are the usual mistake. A quick {chow} can leave you with a finished hand worth 3, which cannot win.', '最常见的错误是乱吃乱碰：匆忙{chow}一口，结果牌凑齐了却只有 3 番，和不了。') },
          { p: L('At a real table, declaring a win that falls short is a foul with a penalty. The app simply will not offer the win.', '真实比赛中不够番而喊和属于错和，要受罚。本应用在番数不够时不会显示和牌按钮。') },
        ],
      },
      {
        id: 'payment', title: L('Who pays whom', '谁付给谁'),
        intro: L('All chips here are play chips. Every loser pays 8, and the hand’s value is paid on top.', '本应用只用模拟筹码。每位输家都付 8 分底分，另外再付和牌的番数。'),
        blocks: [
          { figure: 'payment' },
          { list: [
            L('**{^dianhu}**: the discarder pays 8 + {fan}. The other two pay 8 each.', '**{dianhu}**：点炮者付 8 + 番数，另外两家各付 8。'),
            L('**{^zimo}**: all three pay 8 + {fan}.', '**{zimo}**：三家各付 8 + 番数。'),
            L('**{^huangpai}**: nobody pays.', '**{huangpai}**：互不支付。'),
          ] },
          { p: L('So a 12 {fan} hand earns 36 on a discard and 60 on a self-draw. {^flower|s} count towards the payment.', '所以 12 {fan}的牌，点和收 36，自摸收 60。{flower}计入付分。') },
          { p: L('A session is usually 16 hands: four rounds of four, one for each {quanfeng}. The highest total wins.', '正式比赛一局为 16 盘：东、南、西、北四圈，每圈四盘，以总分定名次。') },
        ],
      },
      {
        id: 'safety', title: L('When to play safe', '什么时候该防守'),
        intro: L('Throwing the winning tile costs you the whole value of the hand. Late in a hand, a {anquan} can be the best move.', '点炮要额外付出整手牌的番数。到了后期，打一张{anquan}可能才是最好的选择。'),
        blocks: [
          { p: L('Look at how many copies are already on the table. The more you can see, the fewer hands can be waiting for it.', '看这张牌在桌面上已经出现了几张。出现得越多，别人在等它的可能就越小。') },
          { figure: 'risk' },
          { list: [
            L('{^honor|s} are safer than numbers, and 1s and 9s are safer than middle tiles.', '{honor}比序数牌安全，一、九比中间张安全。'),
            L('An opponent with three exposed sets is probably {ting}.', '有三副{fulu}的对手很可能已经{ting}。'),
            L('If you are two or more tiles away late in the hand, your chance to win is small. Stop attacking and throw safe tiles.', '后期还差两张以上时，自己和牌的机会已经很小，应当放弃进攻，打安全牌。'),
          ] },
        ],
      },
    ],
  },
];
export const LESSONS = LEVELS.flatMap((l) => l.lessons.map((x) => ({ ...x, level: l.id })));
export const levelOf = (id: string) => LEVELS.find((l) => l.id === id)!;
export const CORE_LEVELS = LEVELS.filter((l) => !l.optional);
