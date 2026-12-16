/* Ready-made contests for each journalism group, built from each group's published rules (checked Dec. 2026).
   Shared by the browser and the server. Hosts can change anything after they create a contest. */
const TL = typeof L !== 'undefined' ? L : require('./logic.js');

const ORGS = { meet: 'Virtual UIL meet', atpi: 'ATPI' };      // two formats for now: the virtual UIL journalism meet and ATPI's contests

/* Entry types. Every contest in every template is one of these plus a few rules. */
const TY = {
  photo: { kind: 'upload', area: 'photo', accept: 'file', prompt: false, caption: 'none', bw: 'yes' },
  design: { kind: 'upload', area: 'design', accept: 'file', prompt: false },
  story: { kind: 'upload', area: 'writing', accept: 'both', prompt: false },
  video: { kind: 'upload', area: 'video', accept: 'link', prompt: false },
  audio: { kind: 'upload', area: 'audio', accept: 'link', prompt: false },
  online: { kind: 'upload', area: 'online', accept: 'link', prompt: false },
  pub: { kind: 'upload', area: 'publication', accept: 'both', prompt: false },
  app: { kind: 'upload', area: 'portfolio', accept: 'both', prompt: false },
  live: { kind: 'inperson', area: 'writing', onsite: true },
  timed: { kind: 'writing', area: 'writing', prompt: true }
};
const AW = {
  placeHM: { method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'] },
  rateSEH: { method: 'rate', levels: ['Superior', 'Excellent', 'Honorable mention'] }
};

/* Turn a short list into contests. Each item: [code, name, type, extra rules]. */
function mk(list, opts) {
  const o = opts || {}, used = new Set(), out = [];
  for (const [code, name, type, extra] of list) {
    let p = code ? ((o.lead || '') + code) : name.split(/[^A-Za-z0-9]+/).filter(w => w && !/^(and|of|the|or|a|on|for|with|in)$/i.test(w)).map(w => w[0]).join('');
    p = p.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'E';
    let q = p, n = 2; while (used.has(q)) q = p.slice(0, 3) + n++; used.add(q);
    out.push(TL.catDefaults(Object.assign({ fee: o.fee || 0 }, TY[type] || TY.story, o.common || {}, { name: code ? code + ' ' + name : name, id: TL.catSlug(q + ' ' + name), prefix: q, start: 1 }, extra || {})));
  }
  return out;
}
const noDates = () => ({ regDeadline: '', windowStart: '', windowEnd: '', photoStart: '', photoEnd: '', payDeadline: '' });
function shell(o) {
  return Object.assign({ name: '', intro: '', dates: noDates(), payGate: false, pay: { payTo: '', address: '', memo: '', note: '' }, conferences: TL.CONFERENCES.slice(), divisions: [], schoolFee: 0, awards: AW.placeHM, cats: [] }, o);
}
const US = ['High school', 'Middle school'];

/* ===================== ATPI ===================== */
const atpiPlace = { method: 'screen', levels: ['1st', '2nd', '3rd', 'First honorable mention', 'Honorable mention'], rounds: 'Two judges give each entry a thumbs up or down; a third breaks a split. Finalists are placed. Best of Show in each division.' };
const atpiFall = y => {
  const P = (n, x) => ['', n, 'photo', x], V = n => ['', n, 'video', { maxPer: 1 }];
  return shell({
    name: 'ATPI Fall Contest ' + y, conferences: ['Texas school', 'Out-of-state school'], divisions: ['Advanced', 'Beginning', 'K-8', 'Faculty'], awards: atpiPlace,
    intro: 'Up to three images per student in a category. Color and black-and-white compete together. JPEG at maximum quality, no more than 4500 px on a side, with division, category, student, school, city and instructor in the caption field. Entries are $1 each for ATPI members and $2 for non-members.',
    cats: mk([P('Architecture / Cityscape'), P('Landscape'), P('Fashion'), P('Sports Action'), P('Sports Reaction'), P('Nature'), P('Student Life'), P('Open'), P('Still Life'), P('Advertising'), P('Animal'), P('Time Exposure'),
      P('Documentary / Street Photography'), P('Travel'), P('Food'), P('Performance'), P('Thematic'), P('Studio Portrait'), P('Fine Art / Environmental Portrait'),
      P('Photo Story', { pieces: 5, maxPer: 1, caption: 'full' }), P('Portfolio', { pieces: 5, maxPer: 1 }), P('Digitally Constructed / Original Work', { pieces: 5, maxPer: 1 }), P('Digitally Constructed / AI Assisted', { pieces: 5, maxPer: 1 }),
      P('Black and White Darkroom Print', { rules: 'Mount on 11x14 black or white board with the entry form on the back. Upload a photo of the print here and mail the print.' }),
      V('Multimedia Projects'), V('Advertisement/PSA'), V('Documentary'), V('Dramatic Short Film'), V('Comedic Short Film'), V('News'), V('Video Thematic'), V('Sports Package'), V('Feature Package')], { fee: 1, common: { maxPer: 3 } })
  });
};
const atpiPoints = { method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'], points: [4, 3, 2, 1], sweeps: 'Top Program', rounds: 'Points: 4 for first, 3 for second, 2 for third, 1 for honorable mention. A tie-breaker picks one winner.' };
const atpiTop = y => shell({
  name: 'ATPI Top Program ' + y, schoolFee: 20, conferences: ['Texas school'], awards: atpiPoints,
  intro: 'Schools enter 10-image portfolios in up to four categories, representing at least five students. No student may have more than two photos in a portfolio. The instructor must be a Texas ATPI member. AI images only in Thematic, and the description must say so. $20 per school.',
  cats: mk([['', 'Architecture'], ['', 'Sport'], ['', 'Documentary/Photojournalism', { rules: 'No digital manipulation.' }], ['', 'Landscape/Nature'], ['', 'Portrait'], ['', 'Still Life'], ['', 'Commercial/Advertising'], ['', 'Thematic', { rules: 'One school-selected theme. The first image is a text explanation of the theme.' }]].map(x => [x[0], x[1], 'photo', x[2]]), { common: { pieces: 10, perSchool: 1, maxPer: 1, team: 0 } })
});
const atpiRising = y => shell({
  name: 'ATPI Rising Star Program ' + y, conferences: ['Texas school'], awards: Object.assign({}, atpiPoints, { sweeps: 'Rising Star Program' }),
  intro: 'For programs that want portfolio practice before Top Program. Up to four 10-image portfolios representing at least four students.',
  cats: mk(['Architecture', 'Cellphone/Smartphone', 'Commercial/Advertising', 'Documentary/Photojournalism', 'Landscape/Nature', 'Portrait', 'Sports', 'Still Life', 'Thematic'].map(n => ['', n, 'photo']), { common: { pieces: 10, perSchool: 1, maxPer: 1, team: 0 } })
});
const atpiVideo = y => shell({
  name: 'ATPI Top Video Program ' + y, schoolFee: 20, conferences: ['Texas school'], awards: Object.assign({}, atpiPoints, { sweeps: 'Top Video Program', rounds: 'A school enters two videos in a category, judged together, in up to four categories. 4-3-2-1 points; ties go to a head-to-head judging.' }),
  intro: 'Two videos per category, up to four categories. Each student may direct only one video per category. Post videos publicly and send the links. $20 per school.',
  cats: mk([['', 'News Package (1-4 min.)'], ['', 'Sports Package (1-4 min.)'], ['', 'Feature Package (1-4 min.)'], ['', 'Dramatic Short Film (10 min. max.)'], ['', 'Comedic Short Film (10 min. max.)'], ['', 'Documentary'], ['', 'PSA/Advertisement (1 min. max.)']].map(x => [x[0], x[1], 'video']), { common: { pieces: 2, perSchool: 1, maxPer: 1, team: 0 } })
});
const atpiWinter = y => shell({
  name: 'ATPI Winter Conference Contests ' + y, divisions: ['Student', 'Faculty'],
  awards: { method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'] },
  intro: 'Pre-conference contests are uploaded before the conference; on-site contests happen Friday. Students must register for the conference and turn in a signed release form. $10 per individual contest and $25 per team unless noted.',
  cats: mk([
    ['', 'Environmental Self Portrait (pre-conference)', 'photo', { fee: 0.5, maxPer: 1, rules: 'Made after the theme is announced. Single photo; basic editing only. 50 cents for ATPI members, $1 for non-members.' }],
    ['N500', '"The B.I.G. 72" Video (pre-conference, 72 hours)', 'video', { fee: 25, team: 0, perSchool: 0, rules: 'Topic posted Thursday night; 3 minutes maximum; credit royalty-free music. Teams of students and instructors.' }],
    ['N101', 'Picture Package (pre-conference)', 'photo', { fee: 10, pieces: 3, maxPer: 1, rules: 'Choose one of the posted themes. Images made after the themes are posted; editing allowed, no AI.' }],
    ['N102', 'School Portfolio (teams of four, pre-conference)', 'photo', { fee: 25, pieces: 4, team: 4, perSchool: 3, rules: 'One image from each team member, uploaded under the teacher\'s name with each student\'s name in the metadata.' }],
    ['N105', 'Cropped (pre-conference and on-site rounds)', 'photo', { fee: 10, perSchool: 3, maxPer: 1, rules: 'First round uploaded before the conference; elimination rounds on site.' }],
    ['N106', 'Digital Image (on-site)', 'photo', { fee: 10, perSchool: 3, onsite: true, rules: 'Two hours to shoot from a list of categories. No manipulation. Bring a laptop to select and upload entries.' }],
    ['N107', 'Digital Editing (on-site)', 'design', { fee: 10, perSchool: 3, onsite: true, rules: 'Edit a series of provided images on your own laptop.' }],
    ['N108', 'Photo Scavenger Hunt (on-site, teams of 1-3)', 'live', { fee: 25, team: 3, perSchool: 3, rules: 'Two-hour shoot; turn in the tally sheet and card.' }],
    ['N111', 'News Video (on-site, teams of 1-3)', 'video', { fee: 25, team: 3, perSchool: 3, onsite: true, rules: 'Theme posted the night before; about 28 hours; 3 minutes maximum; must include two interviews.' }],
    ['N114', 'Artistic Video (on-site, teams of 1-3)', 'video', { fee: 25, team: 3, perSchool: 3, onsite: true, rules: 'Theme posted the night before; about 28 hours; 5 minutes maximum.' }],
    ['N400', 'Faculty Digital (on-site)', 'photo', { fee: 0, onsite: true }],
    ['A200', 'Advanced Portfolio Review/Contest: Art', 'photo', { fee: 10, pieces: 10, maxPer: 1, rules: 'Juniors and seniors. 5 to 10 images.' }],
    ['J200', 'Advanced Portfolio Review/Contest: Photojournalism', 'photo', { fee: 10, pieces: 10, maxPer: 1, rules: 'Juniors and seniors. 5 to 10 images.' }],
    ['R100', 'Beginning Portfolio Review/Contest', 'photo', { fee: 10, pieces: 5, maxPer: 1, rules: 'No more than five images.' }]
  ], { fee: 10 })
});
const atpiSocial = y => shell({
  name: 'ATPI Social Media Contests ' + y + '-' + String(+y + 1).slice(2), conferences: ['Any school'], divisions: ['Student', 'Faculty'],
  awards: { method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'] },
  intro: 'Monthly themes for K-12 students and teachers anywhere; ATPI membership isn\'t required. Post up to five images on Instagram or Bluesky with your name, school and the month\'s hashtag by midnight Central on the due date, then send the post links here. Entries can\'t be entered in other ATPI contests. Free.',
  cats: mk(['August', 'September', 'October', 'November', 'December', 'January', 'February', 'March', 'April', 'May'].map(m => ['', m + ' theme', 'online', { maxPer: 5, rules: 'Set this month\'s theme, hashtag and due date.' }]))
});

/* ===================== the list hosts pick from ===================== */
const TEMPLATES = [
  ['virtual', 'meet', 'Virtual UIL journalism meet', 'UIL writing, design and photo contests with windows, prompts and uploads (the Caney Creek format).', y => Object.assign(TL.virtualMeetTemplate(y), { divisions: [], schoolFee: 0, awards: AW.placeHM })],
  ['atpi-fall', 'atpi', 'Fall Contest', '33 photo and video categories, three images per student, by division.', atpiFall],
  ['atpi-top', 'atpi', 'Top Program (spring portfolios)', '10-image school portfolios in eight categories.', atpiTop],
  ['atpi-rising', 'atpi', 'Rising Star Program (spring portfolios)', 'Portfolio practice before Top Program.', atpiRising],
  ['atpi-video', 'atpi', 'Top Video Program', 'Seven video categories, two videos each.', atpiVideo],
  ['atpi-winter', 'atpi', 'Winter Conference contests', 'Pre-conference uploads, on-site shoots, video, scavenger hunt and portfolio reviews.', atpiWinter],
  ['atpi-social', 'atpi', 'Social Media Contests', 'Monthly themes; students and teachers send links to their posts.', atpiSocial]
].map(([key, org, name, blurb, make]) => ({ key, org, name, blurb, make }));

function templateList() { return TEMPLATES.map(t => ({ key: t.key, org: t.org, orgName: ORGS[t.org], name: t.name, blurb: t.blurb, count: t.make(2027).cats.length })); }
function makeTemplate(key, year) {
  const t = TEMPLATES.find(x => x.key === key) || TEMPLATES[0], y = +year || new Date().getFullYear() + 1;
  return Object.assign(t.make(y), { org: t.org, template: t.key });
}

if (typeof module !== 'undefined') module.exports = { ORGS, templateList, makeTemplate };
