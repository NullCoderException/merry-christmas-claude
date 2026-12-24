// The things there are to talk about.
//
// The simulation never decides what a word will come to mean. It only knows
// which ideas sit near each other, so that a listener who misunderstands, or a
// speaker who is stuck, lands somewhere human. The neighbourhoods lean on
// colexifications that are widespread in real languages: moon and month, tree
// and firewood, breath and spirit, hand and five.
//
// id | gloss | class | how often it comes up | how easily it is pointed at (0-9)
//    | where it is found | nearby ideas (weight) | natural compounds | sound
//
// Classes: n thing, b body, k kin and people, v verb, q quality, a abstract,
// t craft (does not exist until someone invents it), g small grammar words.

const DATA = `
i|I|g|14|9||person2 body1||
you|you|g|14|9||person2 not1||
not|not|g|9|4||die1 empty3||
who|who|g|5|3||person3||
this|this|g|8|9||here1||
one|one|g|6|7||alone3 finger3 this2||
two|two|g|5|8||eye2 pair1 breast1||
three|three|g|4|8||many2|two+one|
many|many|g|5|6||big3 herd2 sand2 star1|sand+sand|
five|five|g|2|7||hand9||
person|person|k|9|9||i1 body3 name1||
mother|mother|k|9|9||milk3 breast4 old1||ma
father|father|k|7|9||old3 big1||pa
child|child|k|8|9||small6 seed3 egg1|small+person|
kin|kin|k|5|4||blood5 house2 person3|blood+person|
friend|friend|k|4|4||kin3 hand2 two2|hand+person|
stranger|stranger|k|2|6||sea2 path3 not2|path+person sea+person|
ancestor|ancestor|k|2|2||root5 old5 bone4 father3|old+father root+person|
elder|elder|k|3|7||old7 ash2 father2|old+person|
head|head|b|5|9||mountain1 stone2 big1||
hair|hair|b|3|9||grass4 feather4||
eye|eye|b|7|9||see4 star1 seed2||
ear|ear|b|4|9||hear5 leaf2||
mouth|mouth|b|5|9||eat2 speak2 cave2 door1||
tongue|tongue|b|4|9||speak5 mouth3 flame1||
tooth|tooth|b|4|9||bone3 stone1 bite1||
hand|hand|b|7|9||five3 finger3 branch1 give1||
finger|finger|b|3|9||hand4 branch2 root1||
foot|foot|b|5|9||root2 path1 walk2||
breast|breast|b|3|9||milk6 mother2 hill1||
heart|heart|b|5|5||stone1 seed2 fire1 breath2 middle1||
blood|blood|b|5|8||red4 kin2 river1|red+water|
bone|bone|b|4|9||stone2 tooth2 branch2||
skin|skin|b|4|9||bark6 leaf1 hide1||
belly|belly|b|4|9||cave1 pot1 hungry1||
breath|breath|b|4|6||wind7 smoke2 live2|mouth+wind|hu
tear|tear|b|3|8||rain3 salt3 dew2|eye+water|
body|body|b|4|8||person3 skin1 bone1||
water|water|n|11|9||rain3 river3 drink3||
sea|sea|n|7|9|sea|water3 salt3 big1|big+water salt+water|sh
tide|tide|n|5|7|sea|sea4 breath2 moon3|moon+water sea+breath|
wave|wave|n|4|9|sea|hill2 sea3 hair1|sea+hill|sh
salt|salt|n|4|8|sea|sea6 sand1 white1|sea+sand|
river|river|n|6|9|river|water5 path3 snake2|water+path|
rain|rain|n|6|9||water5 sky2 cloud3|sky+water|pt
snow|snow|n|4|9|mountain|white5 rain2 feather2 cold2|white+rain|
ice|ice|n|3|9|mountain|stone3 cold5 snow4|cold+stone|
dew|dew|n|2|7||tear2 water3 morning3|morning+water|
cloud|cloud|n|4|8||smoke4 sky3 wool1|sky+smoke|
fog|fog|n|3|8|marsh|smoke4 cloud6 breath1|sea+smoke|
sky|sky|n|5|8||blue3 cloud2 god1 day2||
sun|sun|n|6|9||day6 fire3 eye1|day+fire|
moon|moon|n|5|9||month5 night2 white1|night+sun|
star|star|n|4|9||eye2 fire1 dew1|night+eye|
wind|wind|n|5|7||breath5 cold1|sky+breath|hu
thunder|thunder|n|3|7||drum1 sky2 anger2|sky+speak|br
fire|fire|n|8|9||sun2 red2 wood1 burn4||
smoke|smoke|n|4|9||breath2 fog3 fire2|fire+breath|
ash|ash|n|3|9||dust5 fire2 white1|fire+dust|
dust|dust|n|2|8||sand4 earth3 ash3||
earth|earth|n|6|9||dust2 sand1 mother1||
stone|stone|n|6|9||bone1 mountain2 hard1||
sand|sand|n|4|9|sea|dust4 earth2 many1||
mountain|mountain|n|4|9|mountain|stone3 head2 big3|big+stone|
hill|hill|n|3|9||mountain4 breast2 head2|small+mountain|
cave|cave|n|2|9|mountain|mouth4 house3 empty2|stone+mouth stone+house|
island|island|n|2|7|sea|stone2 earth4 alone1|sea+earth|
path|path|n|6|9||foot2 river1 story1||
tree|tree|n|7|9||wood5 forest2 branch1||
wood|wood|n|6|9||tree6 fire1 bone1||
forest|forest|n|4|9|forest|tree6 dark2 many1|many+tree|
leaf|leaf|n|4|9||ear1 tongue1 hair2|tree+ear|
branch|branch|n|3|9||hand3 finger2 tree3|tree+hand|
root|root|n|3|8||foot4 hair1 tree2|tree+foot|
bark|bark|n|3|8|forest|skin7 tree1|tree+skin|
seed|seed|n|4|9||eye2 egg2 small3 child1||
grass|grass|n|4|9||hair4 leaf3 green2|earth+hair|
reed|reed|n|3|9|marsh|grass5 song1 bone1|water+grass|
flower|flower|n|3|9||red1 star1 leaf2|leaf+fire|
fruit|fruit|n|4|9|forest|egg2 sweet2 tree1|tree+egg|
honey|honey|n|2|8|forest|sweet5 bee3|bee+water|
bee|bee|n|2|8|forest|honey4 fly1|honey+bird|zz
bird|bird|n|6|9||feather2 fly3||tw
heron|heron|n|3|9|marsh|bird5 reed2 alone1 old1|reed+bird water+bird|kr
gull|gull|n|4|9|sea|bird5 sea2 white1|sea+bird|kr
crow|crow|n|3|9||bird4 black4 night1|black+bird|kr
owl|owl|n|2|8|forest|bird4 night3 ancestor1|night+bird|uu
eagle|eagle|n|2|8|mountain|bird4 mountain1 big1|mountain+bird|
feather|feather|n|3|9||hair3 leaf2 bird2|bird+hair|
egg|egg|n|4|9||seed2 stone1 child1|bird+seed|
fish|fish|n|8|9|water|eat1 water1||
whale|whale|n|2|8|sea|fish4 big3 island1|big+fish|
seal|seal|n|3|9|sea|dog3 fish2 sea1|sea+dog|
eel|eel|n|3|9|marsh|snake6 fish2|water+snake|
shell|shell|n|3|9|sea|skin1 ear2 bowl2|sea+ear|
snake|snake|n|3|8||path1 eel2 root1||ss
dog|dog|n|5|9||friend1 wolf3||wf
wolf|wolf|n|2|7|forest|dog5 night1 hungry1|night+dog|uu
deer|deer|n|4|8|forest|branch1 run2|branch+head|
goat|goat|n|3|9|mountain|deer3 white1|mountain+deer|mh
frog|frog|n|2|9|marsh|rain2 speak1|rain+child|kr
spider|spider|n|2|9||net2 hand1 weave2||
day|day|n|6|6||sun5 sky2 white1||
night|night|n|6|7||black4 sleep3 dark5||
morning|morning|n|4|5||day3 white1 red1 new1|new+day|
month|month|n|3|3||moon9||
winter|winter|n|4|5||cold4 snow4 old1|cold+sun|
summer|summer|n|4|5||sun4 fruit1 day1|big+sun|
house|house|n|7|9||skin1 cave2 kin2||
door|door|n|3|9||mouth5 path1 house1|house+mouth|
big|big|q|7|7||mountain1 many2 old1||
small|small|q|6|7||child3 seed2||
old|old|q|5|6||ash1 bone1 winter1||
new|new|q|4|5||child1 green3 morning1||
good|good|q|7|4||sweet4 sun1 full2||
bad|bad|q|5|4||black1 rot2 cold1||
hot|hot|q|4|7||fire5 sun2 anger1||
cold|cold|q|5|7||winter3 ice3 stone1||
red|red|q|3|8||blood6 fire1||
white|white|q|3|8||snow4 salt1 bone1 milk2||
black|black|q|3|8||night4 ash1 crow2||
green|green|q|3|8||grass4 leaf4 blue3||
blue|blue|q|2|8||sky4 sea3 green4||
sweet|sweet|q|3|6||honey4 good2 fruit2||
heavy|heavy|q|3|7||stone4 big2||
empty|empty|q|2|6||cave2 not3 shell2||
full|full|q|2|6||big2 belly1 moon1||
hungry|hungry|q|4|5||belly4 empty3 wolf1||
alone|alone|q|2|3||one5 heron1 island2||
eat|eat|v|9|8||bite2 mouth1 fish1||
drink|drink|v|5|8||water4 eat2||
see|see|v|8|6||eye4 know2||
hear|hear|v|6|5||ear4 know2||
speak|speak|v|7|7||mouth2 tongue3 say1||
sing|sing|v|4|7||speak3 bird2 weep1||
sleep|sleep|v|6|8||night2 die2||
dream|dream|v|2|1||sleep5 night2 see2|sleep+see|
die|die|v|5|6||sleep3 cold1 go2 fall1||
live|live|v|4|3||breath3 new1 house1||
give|give|v|6|7||hand3||
hold|hold|v|4|8||hand4||
go|go|v|9|7||foot2 path2||
come|come|v|8|7||go4 here1||
fall|fall|v|4|8||rain1 die1 stone1||
burn|burn|v|4|8||fire5 red1 love1||
bind|bind|v|3|8||rope3 hold3 spider1||
wait|wait|v|3|2||heron1 hold2 see1 sleep1||
seek|seek|v|4|3||go2 see2 dog1||
laugh|laugh|v|4|8||mouth2 good1 bird1||ha
weep|weep|v|4|8||tear4 rain2 sing1||
know|know|v|5|1||see4 hear2 hold2||
forget|forget|v|2|1||not2 fall2 fog2 sleep1|not+know|
remember|remember|v|2|1||know2 hold3 root1 hear1|know+come|
name|name|a|4|3||person1 speak3 ear1||
word|word|a|3|2||speak4 tongue3 name3 seed1|mouth+seed|
story|story|a|3|2||path3 word3 speak2 smoke1|old+word word+path|
song|song|a|3|4||sing6 bird2 wind1|sing+word|
love|love|a|4|2||heart3 fire1 hold2 honey2 hungry1|heart+fire heart+hold|
grief|grief|a|3|1||heavy4 tide1 stone2 rain2 night2 tear3 winter1|heart+stone heavy+heart|
fear|fear|a|3|2||cold4 night3 wolf2 owl1|cold+heart|
anger|anger|a|3|3||fire4 hot4 thunder3 red2|hot+heart|
joy|joy|a|3|3||laugh3 sun3 sweet2 morning2|heart+sun|
spirit|spirit|a|2|1||breath6 wind3 smoke2 ancestor3|breath+person|
death|death|a|3|2||die5 night2 winter2 ash2 owl1|long+sleep|
luck|luck|a|2|1||fish1 wind2 star3 hand1|good+wind|
debt|debt|a|2|1||bind3 heavy3 give3 rope2|bind+hand|
peace|peace|a|2|1||sleep2 snow1 full1 friend3 water1|good+sleep|
time|time|a|2|1||river3 moon3 sun2 tide3 day2|river+day|
home|home|a|4|3||house5 fire3 kin2 smoke1|fire+house|
secret|secret|a|2|1||cave2 root2 seed1 dark2|not+word|
boat|boat|t|5|9|sea|shell3 tree3 hand1 bird1|sea+house tree+shell|
net|net|t|4|9|water|spider3 hair1 bind2|spider+hand|
rope|rope|t|3|9||snake3 hair2 bind3 root2|grass+snake|
pot|pot|t|4|9||belly3 earth3 shell2|earth+belly|
cloth|cloth|t|4|9||skin4 spider2 leaf1|spider+skin|
bread|bread|t|5|9||seed2 stone1 eat3 ash1|fire+seed|
drum|drum|t|3|9||heart3 thunder4 skin2|skin+thunder|du
flute|flute|t|2|9||reed6 bone3 bird2|reed+song|uu
lamp|lamp|t|3|9||star3 moon2 fire3 eye1|house+star|
bronze|bronze|t|3|9||red3 stone3 sun2|red+stone fire+stone|
bridge|bridge|t|2|9|river|path3 tree1 bone1|river+path|
market|market|t|3|6||path1 give3 speak1 many2|give+path|
writing|writing|t|2|7||crow2 branch1 bird1 word3 foot1|crow+foot|
`;

export const CONCEPTS = [];
export const CI = Object.create(null);

for (const line of DATA.trim().split('\n')) {
  const [id, gloss, cls, freq, point, where, near, compounds, sound] = line.split('|');
  CI[id] = CONCEPTS.length;
  CONCEPTS.push({ i: CONCEPTS.length, id, gloss, cls, freq: +freq, point: +point / 9, where, near, compounds, sound: sound || '' });
}
for (const c of CONCEPTS) {
  c.near = c.near.split(' ').filter(Boolean).map((x) => {
    const m = /^([a-z]+?)(\d)$/.exec(x);
    return m && m[1] in CI ? { c: CI[m[1]], w: +m[2] } : null;
  }).filter(Boolean);
  c.compounds = c.compounds.split(' ').filter(Boolean).map((x) => x.split('+').map((y) => CI[y]))
    .filter((x) => x.every((y) => y !== undefined));
}
// Which ideas might c be mistaken for? The relation run in both directions.
for (const c of CONCEPTS) c.kin = c.near.map((x) => ({ ...x }));
for (const c of CONCEPTS) for (const n of c.near) {
  const other = CONCEPTS[n.c];
  if (!other.kin.some((k) => k.c === c.i)) other.kin.push({ c: c.i, w: n.w * .5 });
}
for (const c of CONCEPTS) {
  c.kinC = c.kin.map((k) => k.c);
  c.kinW = c.kin.map((k) => k.w);
}

export const N = CONCEPTS.length;

// The slow-changing everyday words that historical linguists compare first,
// after Morris Swadesh.
export const CORE = `i you not who this one two many person mother child eye ear mouth tongue tooth hand foot heart blood bone skin
water rain sun moon star wind fire smoke ash earth stone path tree leaf root seed bird feather egg fish dog night big small new good
eat drink see hear sleep die give go come name`.split(/\s+/).map((x) => CI[x]);

export const INVENTIONS = CONCEPTS.filter((c) => c.cls === 't').map((c) => c.i);
