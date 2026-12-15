/* Ready-made contests for each journalism group, built from each group's published rules (checked Dec. 2026).
   Shared by the browser and the server. Hosts can change anything after they create a contest. */
const TL = typeof L !== 'undefined' ? L : require('./logic.js');

const ORGS = { uil: 'UIL', ilpc: 'ILPC', atpi: 'ATPI', taje: 'TAJE', jea: 'JEA', sipa: 'SIPA', qs: 'Quill and Scroll', cspa: 'CSPA', nspa: 'NSPA', meet: 'Virtual meets' };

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

/* ===================== UIL ===================== */
const uilMeet = y => shell({
  name: 'UIL Journalism Meet ' + y, conferences: TL.CONFERENCES.slice(),
  intro: 'The five UIL journalism contests, taken on the site or on paper. Papers carry only the contestant number. A dictionary and thesaurus are allowed in news, feature and editorial writing; no resources in copy editing.',
  awards: { method: 'rank', levels: ['1st', '2nd', '3rd', '4th', '5th', '6th'], rounds: 'Judges critique every paper and rank the top six with no ties. The top three advance.' },
  cats: mk([['', 'News Writing', 'timed', { minutes: 45, prefix: 'N' }], ['', 'Feature Writing', 'timed', { minutes: 60, prefix: 'F' }], ['', 'Editorial Writing', 'timed', { minutes: 45, prefix: 'E' }],
    ['', 'Headline Writing', 'timed', { kind: 'headline', minutes: 30, prefix: 'H' }], ['', 'Copy Editing', 'timed', { kind: 'copyedit', minutes: 15, prefix: 'C' }]], { fee: 10 })
});

/* ===================== ILPC ===================== */
const ilpcIAA = { method: 'place', levels: ['1st (gold medal)', '2nd (silver medal)', '3rd (bronze medal)', 'Honorable mention'], rounds: 'Judged by conference. First-place winners go on to Tops in Texas, one statewide winner per category.' };
const ilpcYB = y => shell({
  name: 'ILPC Yearbook IAAs ' + y, awards: ilpcIAA,
  intro: 'Individual Achievement Awards from last year\'s yearbook. One entry per category. Spreads and stories as PDFs; photos as JPGs with the caption in the metadata. Students\' own work only, no AI.',
  cats: mk([['1', 'Theme Selection & Development', 'design'], ['2', 'Headlines', 'design'], ['3', 'Ad Spread', 'design'], ['4', 'Index Spread', 'design'], ['5', 'Captions', 'story'],
    ['6', 'Student-Produced Marketing Campaign', 'design'], ['7', 'Feature Spread', 'design'], ['8', 'Student Life-Focused Spread', 'design'], ['9', 'Sports-Focused Spread', 'design'], ['10', 'Academic-Focused Spread', 'design'],
    ['11', 'Class Spread', 'design'], ['12', 'Club/Organization-Focused Spread', 'design'], ['13', 'Blended Coverage Spread', 'design'], ['14', 'Infographic', 'design'], ['15', 'Student Life Feature Story', 'story'],
    ['16', 'Academic Feature Story', 'story'], ['17', 'Sports Feature Story', 'story'], ['18', 'Club and Organization Feature Story', 'story'], ['19', 'Personality Profile Story', 'story'],
    ['20', 'Sports Action Photo', 'photo'], ['21', 'Sports Feature Photo', 'photo'], ['22', 'Academic Photo', 'photo'], ['23', 'Student Life Photo', 'photo'], ['24', 'Club/Organization Photo', 'photo'], ['25', 'Portrait', 'photo'],
    ['26', 'Photo Portfolio', 'photo', { pieces: 3 }]], { lead: 'Y', common: { perSchool: 1, maxPer: 1 } })
});
const ilpcCY = y => shell({
  name: 'ILPC Current Year Yearbook IAAs ' + y, awards: ilpcIAA,
  intro: 'Work from this year\'s book. One entry per category; work entered here can\'t be entered in next year\'s Yearbook IAAs.',
  cats: mk([['1', 'Feature Spread', 'design'], ['2', 'Student Life-Focused Spread', 'design'], ['3', 'Sports-Focused Spread', 'design'], ['4', 'Academic-Focused Spread', 'design'], ['5', 'People Section Spread', 'design'],
    ['6', 'Club/Organization-Focused Spread', 'design'], ['7', 'Blended Coverage Spread', 'design'], ['8', 'Story', 'story'], ['9', 'Photo Portfolio (seniors only)', 'photo', { pieces: 3, perSchool: 2 }]], { lead: 'CY', common: { perSchool: 1, maxPer: 1 } })
});
const ilpcPrint = y => shell({
  name: 'ILPC Print News IAAs ' + y, awards: ilpcIAA,
  intro: 'Up to two entries per school in categories 1 through 30. A piece of work may be entered in only one ILPC contest. No AI-assisted or generated work.',
  cats: mk([['1', 'News Writing'], ['2', 'News Feature'], ['3', 'Editorial Writing'], ['4', 'Sports News Story'], ['5', 'Sports Feature Story'], ['6', 'Feature Writing'], ['7', 'Entertainment Review'], ['8', 'Entertainment Feature'],
    ['9', 'Photo Story', 'design'], ['10', 'Personal Column'], ['11', 'Personal Opinion Column'], ['12', 'Sports Column'], ['13', 'In-Depth News/Feature Package', 'design'], ['14', 'Student Art', 'design'], ['15', 'Infographic/Sidebar', 'design'],
    ['16', 'Cartoon', 'design'], ['17', 'Sports Page/Spread Design', 'design'], ['18', 'Feature Page/Spread Design', 'design'], ['19', 'Entertainment Page/Spread Design', 'design'], ['20', 'News Page/Spread Design', 'design'],
    ['21', 'Editorial Page/Spread Design', 'design'], ['22', 'Page One Newspaper Design', 'design'], ['23', 'Page One News Magazine Design', 'design'], ['24', 'General News Photograph', 'photo'], ['25', 'Feature Photograph', 'photo'],
    ['26', 'Entertainment Photograph', 'photo'], ['27', 'Sports Action Photograph', 'photo'], ['28', 'Sports Feature Photograph', 'photo'], ['29', 'Portrait', 'photo'], ['30', 'Photo Portfolio', 'photo', { pieces: 3 }],
    ['31', 'Headlines', 'story', { perSchool: 1 }]].map(x => [x[0], x[1], x[2] || 'story', x[3]]), { lead: 'P', common: { perSchool: 2, maxPer: 1 } })
});
const ilpcOnline = y => shell({
  name: 'ILPC Online News IAAs ' + y, awards: ilpcIAA, conferences: ['All schools'],
  intro: 'Two entries per category, except Headlines and Social Media (one each). Entries are links to your news site. Not judged by conference; groups are set by the number of entries.',
  cats: mk([['1', 'News Writing'], ['2', 'News Feature'], ['3', 'Editorial Writing'], ['4', 'Sports News Story'], ['5', 'Sports Feature Story'], ['6', 'Feature Writing'], ['7', 'Entertainment Review'], ['8', 'Entertainment Feature'],
    ['9', 'Photo Slide Show', 'online'], ['10', 'Personal Column'], ['11', 'Personal Opinion Column'], ['12', 'Sports Column'], ['13', 'In-Depth News/Feature Package', 'online'], ['14', 'Computer Art', 'design'], ['15', 'Student Artwork/Cartoon', 'design'],
    ['16', 'Infographic/Sidebar', 'design'], ['17', 'Multimedia Package', 'online'], ['18', 'Video Story', 'video'], ['19', 'General News Photograph', 'photo'], ['20', 'Feature Photograph', 'photo'], ['21', 'Entertainment Photograph', 'photo'],
    ['22', 'Sports Action Photograph', 'photo'], ['23', 'Sports Feature Photograph', 'photo'], ['24', 'Portrait', 'photo'], ['25', 'Photo Portfolio', 'photo', { pieces: 3 }], ['26', 'Headlines', 'online', { perSchool: 1 }],
    ['27', 'Podcast', 'audio'], ['28', 'Social Media', 'online', { perSchool: 1 }]].map(x => [x[0], x[1], x[2] || 'online', x[3]]), { lead: 'O', common: { perSchool: 2, maxPer: 1 } })
});
const ilpcBroadcast = y => shell({
  name: 'ILPC Broadcast IAAs ' + y, awards: ilpcIAA, conferences: ['Small schools', 'Large schools'],
  intro: 'Two entries per category. Post each video where judges can watch it and send the link. Entries over the time limit may be disqualified.',
  cats: mk([['1', 'General News Story (under 4 min.)'], ['2', 'General News Writing'], ['3', 'General Feature Writing'], ['4', 'General Sports Writing'], ['5', 'Feature Story (under 4 min.)'], ['6', 'Documentary (under 10 min.)'],
    ['7', 'General Sports Story (1-3 min.)'], ['8', 'Sports Feature Story (under 4 min.)'], ['9', 'Anchor Team Presentation (2-3 min.)'], ['10', 'Graphics (1 min.)'], ['11', 'Promotion/Commercial/PSA (under 60 sec.)'],
    ['12', 'Technical Directing (5 min. or less)'], ['13', 'Intro Sequence (under 1 min.)'], ['14', 'Daily Announcements (5 min. or less)'], ['15', 'Individual On-Air Talent (2-3 min.)'], ['16', 'Special Coverage (4 min. or less)'],
    ['17', 'Hype Video (5 min. or less)']].map(x => [x[0], x[1], 'video']), { lead: 'B', common: { perSchool: 2, maxPer: 1 } })
});
const ilpcRatings = y => shell({
  name: 'ILPC Ratings and Star Awards ' + y,
  awards: { method: 'rate', levels: ['Award of Distinguished Merit', 'Award of Achievement', 'Award of Honor', 'Award of Merit'], rounds: 'Top-rated publications are considered for Gold, Silver and Bronze Star Awards (the top 10 percent in Texas).' },
  intro: 'Send your publication for a rating and written critique. Include the analysis form. Yearbooks are due Dec. 1; newspaper, online news, broadcast and social media by the February deadline.',
  cats: mk([['', 'Yearbook', 'pub'], ['', 'Print Newspaper', 'pub'], ['', 'Online News', 'online'], ['', 'Broadcast', 'video'], ['', 'Social Media', 'online']], { common: { perSchool: 1, maxPer: 1 } })
});
const ilpcLeaders = y => shell({
  name: 'ILPC Student Leaders of the Year ' + y, awards: { method: 'select', levels: ['Winner', 'Runner-up'] },
  intro: 'Nominate one student per award. Each nomination is an application with work samples and letters, sent as one PDF or a link to a folder.',
  cats: mk([['', 'Online News Editor of the Year'], ['', 'Photo Editor of the Year'], ['', 'Print News Editor of the Year'], ['', 'Video Producer of the Year'], ['', 'Yearbook Editor of the Year']].map(x => [x[0], x[1], 'app']), { common: { perSchool: 1, maxPer: 1 } })
});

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

/* ===================== TAJE ===================== */
const tajeRate = { method: 'rate', levels: ['Superior', 'Excellent', 'Honorable mention'], rounds: 'Superior entries go on to Best of the Best: one overall winner and runners-up in each contest group.' };
const tajeYB = y => shell({
  name: 'TAJE Best in Texas: Yearbook ' + y, awards: tajeRate,
  intro: 'Entries come from last year\'s book. $3 per entry; advisers must be TAJE members advising Texas student media. PDFs for Y1-Y25 and Y34-Y36, JPGs for Y26-Y33 with captions in the metadata. Multiple entries allowed except Y1-Y2 and Y10-Y14. No AI.',
  cats: mk([['Y1', 'Theme Development', 'design', { perSchool: 1 }], ['Y2', 'Theme Copy', 'story', { perSchool: 1 }], ['Y3', 'Headline Writing'], ['Y4', 'Caption Writing'], ['Y5', 'Student Life Copy'], ['Y6', 'Academics Copy'], ['Y7', 'Organizations Copy'], ['Y8', 'Sports Copy'], ['Y9', 'People Copy'],
    ['Y10', 'Student-Designed Cover', 'design', { perSchool: 1 }], ['Y11', 'Student-Designed Endsheets', 'design', { perSchool: 1 }], ['Y12', 'Opening/Closing', 'design', { perSchool: 1 }], ['Y13', 'Title Page Design', 'design', { perSchool: 1 }], ['Y14', 'Dividers', 'design', { perSchool: 1 }],
    ['Y15', 'Student Life Design', 'design'], ['Y16', 'Academics Design', 'design'], ['Y17', 'Organizations Design', 'design'], ['Y18', 'Sports Design', 'design'], ['Y19', 'People Design', 'design'], ['Y20', 'Multi-topic Spread', 'design'],
    ['Y21', 'Sidebar Presentation', 'design'], ['Y22', 'Alternative Copy', 'design'], ['Y23', 'Infographics', 'design'], ['Y24', 'Student-Designed Ads', 'design'], ['Y25', 'Scoreboard Design', 'design'],
    ['Y26', 'Human Interest Photo', 'photo'], ['Y27', 'Student Life Photo', 'photo'], ['Y28', 'Academics Photo', 'photo'], ['Y29', 'Organizations Photo', 'photo'], ['Y30', 'Sports Action Photo', 'photo'], ['Y31', 'Sports Feature Photo', 'photo'], ['Y32', 'Portrait', 'photo'],
    ['Y33', 'Photo Portfolio', 'photo', { pieces: 5 }], ['Y34', 'Design Portfolio', 'design', { pieces: 5 }], ['Y35', 'Story Portfolio', 'story', { pieces: 5 }], ['Y36', 'Marketing Portfolio', 'design', { pieces: 5 }]].map(x => [x[0], x[1], x[2] || 'story', x[3]]), { fee: 3, common: { accept: 'file' } })
});
const tajeNews = y => shell({
  name: 'TAJE Best in Texas: News and Broadcast ' + y, awards: tajeRate,
  intro: '$3 per entry; advisers must be TAJE members. Print entries as PDFs (photos as JPGs), online entries as links, broadcast as public YouTube or Vimeo links. Multiple entries allowed in every category. Don\'t enter the same piece in print and online. No AI.',
  cats: mk([['B1', 'News Story', 'video'], ['B2', 'Feature Story', 'video'], ['B3', 'Sports Story', 'video'], ['B4', 'Commercial/PSA', 'video'], ['B5', 'Anchor', 'video', { team: 1 }], ['B6', 'On-Air', 'video', { team: 1 }],
    ['B7', 'Nonfiction Narrative Podcast', 'audio'], ['B8', 'Interview/Conversational Podcast', 'audio'], ['B9', 'Hybrid Podcast with Host and Interview(s)', 'audio'],
    ['N1', 'Photo Portfolio', 'photo', { pieces: 5 }], ['N2', 'Story Portfolio', 'story', { pieces: 5 }], ['N3', 'Design Portfolio', 'design', { pieces: 5 }], ['N4', 'News Story'], ['N5', 'News-Feature Story'], ['N6', 'Feature Story'], ['N7', 'In-Depth News/Feature Story'],
    ['N8', 'In-Depth Package', 'design'], ['N9', 'Sports Game Story'], ['N10', 'Sports Feature Story'], ['N11', 'Entertainment Feature'], ['N12', 'Headline Writing'], ['N13', 'Caption Writing'], ['N14', 'Staff Editorial'], ['N15', 'Sports Column'],
    ['N16', 'Personal Column'], ['N17', 'Personal Opinion Column'], ['N18', 'Entertainment Review'], ['N19', 'News Photo', 'photo'], ['N20', 'Feature Photo', 'photo'], ['N21', 'Sports Action Photo', 'photo'], ['N22', 'Sports Feature Photo', 'photo'],
    ['N23', 'Portrait', 'photo'], ['N24', 'Editorial Cartoon', 'design'], ['N25', 'Original Artwork', 'design'], ['N26', 'Infographic Presentation', 'design'], ['N27', 'Alternative Copy', 'design'], ['N28', 'News Magazine Cover Design', 'design'],
    ['N29', 'Traditional Newspaper Page One Design', 'design'], ['N30', 'News Page Design', 'design'], ['N31', 'Editorial/Opinion Page Design', 'design'], ['N32', 'Feature Page Design', 'design'], ['N33', 'Sports Page Design', 'design'],
    ['N34', 'Entertainment Page Design', 'design'], ['N35', 'Photo Essay Page', 'design'], ['N36', 'Double Truck Design', 'design'],
    ['O1', 'Photo Portfolio (online)', 'online', { pieces: 5 }], ['O2', 'Story Portfolio (online)', 'online', { pieces: 5 }], ['O3', 'Marketing Portfolio', 'online', { pieces: 5 }], ['O4', 'Multimedia Presentation', 'online'], ['O5', 'Photo Gallery', 'online'],
    ['O6', 'Social Media Reporting', 'online'], ['O7', 'News Story (online)', 'online'], ['O8', 'News-Feature Story (online)', 'online'], ['O9', 'Feature Story (online)', 'online'], ['O10', 'In-Depth News/Feature Story (online)', 'online'],
    ['O11', 'In-Depth Package (online)', 'online'], ['O12', 'Sports Game Story (online)', 'online'], ['O13', 'Sports Feature Story (online)', 'online'], ['O14', 'Entertainment Feature (online)', 'online'], ['O15', 'Headline Writing (online)', 'online'],
    ['O16', 'Caption Writing (online)', 'online'], ['O17', 'Staff Editorial (online)', 'online'], ['O18', 'Sports Column (online)', 'online'], ['O19', 'Personal Column (online)', 'online'], ['O20', 'Personal Opinion Column (online)', 'online'],
    ['O21', 'Entertainment Review (online)', 'online'], ['O22', 'News Photo (online)', 'online'], ['O23', 'Feature Photo (online)', 'online'], ['O24', 'Sports Action Photo (online)', 'online'], ['O25', 'Sports Feature Photo (online)', 'online'],
    ['O26', 'Portrait (online)', 'online'], ['O27', 'Editorial Cartoon (online)', 'online'], ['O28', 'Original Artwork (online)', 'online'], ['O29', 'Infographic Presentation (online)', 'online']].map(x => [x[0], x[1], x[2] || 'story', x[3]]), { fee: 3 })
});
const tajeFF = y => shell({
  name: 'TAJE Fall Fiesta Contests ' + y, awards: { method: 'rate', levels: ['Superior', 'Excellent', 'Honorable mention'], rounds: 'Winners are announced at the Monday morning awards.' },
  intro: 'Pre-register by the deadline; no late entries. $10 per entry, $30 per scavenger hunt team. Students may enter only one Saturday on-site contest. Uploaded contests need a student from the school at the convention. On-site writing can be taken right here on the site with a join code.',
  cats: mk([
    ['', 'News Writing (on-site)', 'timed', { minutes: 120, onsite: true, perSchool: 1 }], ['', 'Editorial Writing (on-site)', 'timed', { minutes: 120, onsite: true, perSchool: 1 }], ['', 'Feature Writing (on-site)', 'timed', { minutes: 120, onsite: true, perSchool: 1 }],
    ['', 'Sports Feature Writing (on-site)', 'timed', { minutes: 120, onsite: true, perSchool: 1 }], ['', 'Review Writing (on-site)', 'timed', { minutes: 150, onsite: true, perSchool: 1 }], ['', 'Headline Writing (on-site)', 'timed', { kind: 'headline', minutes: 120, onsite: true, perSchool: 1 }],
    ['', 'Yearbook Copy (on-site)', 'timed', { minutes: 120, onsite: true, perSchool: 1 }], ['', 'Newspaper Design (on-site)', 'design', { onsite: true, perSchool: 1, maxPer: 1 }], ['', 'Yearbook Theme Package (on-site, team of 2)', 'design', { onsite: true, team: 2, perSchool: 1, maxPer: 1 }],
    ['', 'Editorial Illustration (on-site)', 'design', { onsite: true, perSchool: 1, maxPer: 1 }], ['', 'In-Depth Package (on-site, team of 3)', 'design', { onsite: true, team: 3, perSchool: 1, maxPer: 1 }],
    ['', 'Digital Photo (on-site)', 'photo', { onsite: true, perSchool: 8 }], ['', 'Team Scavenger Hunt (teams of 3-5)', 'live', { fee: 30, team: 5 }], ['', 'Videography (on-site)', 'video', { onsite: true, perSchool: 1, maxPer: 1 }],
    ['', 'Broadcast Package (on-site, team of 2)', 'video', { onsite: true, team: 2, maxPer: 1 }], ['', 'Social Media Reporting (on-site, team of 2)', 'online', { onsite: true, team: 2, maxPer: 1 }], ['', 'Commercial (on-site, team of 2)', 'video', { onsite: true, team: 2, maxPer: 1 }],
    ['', 'Sports Action Photo', 'photo', { perSchool: 3, maxPer: 1 }], ['', 'Sports Reaction Photo', 'photo', { perSchool: 3, maxPer: 1 }], ['', 'Feature Photo', 'photo', { perSchool: 3, maxPer: 1 }], ['', 'News Photo', 'photo', { perSchool: 3, maxPer: 1 }],
    ['', 'Planned Portrait', 'photo', { perSchool: 3, maxPer: 1 }], ['', 'First-Year Photo', 'photo', { perSchool: 3, maxPer: 1 }], ['', 'Photography Portfolio', 'photo', { pieces: 5, perSchool: 3, maxPer: 1 }],
    ['', 'Video Commentary', 'video', { perSchool: 2, maxPer: 1 }], ['', 'Video Commercial/PSA', 'video', { perSchool: 2, maxPer: 1 }], ['', 'Video News Story', 'video', { perSchool: 2, maxPer: 1 }], ['', 'Video Feature Story', 'video', { perSchool: 2, maxPer: 1 }],
    ['', 'Video Sports Story', 'video', { perSchool: 2, maxPer: 1 }], ['', 'Podcast: Non-Fiction Narrative', 'audio', { perSchool: 2, maxPer: 1 }], ['', 'Podcast: Interview/Conversational', 'audio', { perSchool: 2, maxPer: 1 }],
    ['', 'Podcast: Hybrid with Host and Interview(s)', 'audio', { perSchool: 2, maxPer: 1 }], ['', 'Infographic', 'design', { perSchool: 1, maxPer: 1 }], ['', 'Marketing', 'design', { perSchool: 1, maxPer: 1 }],
    ['', 'Beginning Yearbook Design', 'design', { perSchool: 1, maxPer: 1 }], ['', 'Advanced Yearbook Design', 'design', { perSchool: 1, maxPer: 1 }]
  ], { fee: 10 })
});
const tajeBOS = y => shell({
  name: 'TAJE Fall Fiesta Best of Show ' + y, awards: { method: 'rank', levels: ['Best of Show', '2nd', '3rd', '4th', '5th'], rounds: 'Judged Saturday evening; categories may be split by size.' },
  intro: 'Texas programs whose advisers are TAJE members; at least one student must attend. $20 per publication. Broadcast and online links are uploaded ahead; print publications are turned in at registration.',
  cats: mk([['', 'Broadcast (one show)', 'video'], ['', 'Print News (one issue)', 'pub'], ['', 'Online News', 'online'], ['', 'Literary Magazine', 'pub'], ['', 'Yearbook', 'pub']], { fee: 20, common: { perSchool: 1, maxPer: 1 } })
});
const tajeJOY = y => shell({
  name: 'TAJE Texas Journalist of the Year ' + y, conferences: ['Texas school'], awards: { method: 'select', levels: ['Texas Journalist of the Year', 'Runner-up'], rounds: 'The Texas winner goes on to JEA\'s National High School Journalist of the Year.' },
  intro: 'Seniors submit a portfolio of their work as a link to a website or one PDF.',
  cats: mk([['', 'Journalist of the Year Portfolio', 'app', { perSchool: 1, maxPer: 1 }]])
});

/* ===================== JEA ===================== */
const jeaNSMC = y => {
  const on = (c, n, t, x) => [c, n + ' (on-site)', t, Object.assign({ onsite: true }, x || {})], ol = (c, n, t, x) => [c, n, t, x];
  return shell({
    name: 'JEA National Student Media Contests ' + y, conferences: US, awards: Object.assign({}, AW.rateSEH, { rounds: 'Every winner gets a certificate; Superiors also get a medal.' }),
    intro: 'Open to students of JEA member advisers registered for the convention. One student (or team) per school in each contest; one entry per student. Online contests are sent in ahead, and every contest has an in-person part. $30 per entry.',
    cats: mk([on('01', 'Newswriting', 'timed', { minutes: 90 }), on('02', 'Editorial Writing', 'timed', { minutes: 90 }), on('03', 'Feature Writing', 'timed', { minutes: 90 }), on('04', 'Sports Writing', 'timed', { minutes: 90 }),
      on('05', 'Review Writing', 'timed', { minutes: 90 }), on('06', 'Editorial Cartooning', 'live'), on('07', 'Commentary Writing', 'timed', { minutes: 90 }), on('08', 'News Editing/Current Events/Headline Writing', 'live'),
      ol('09', 'Newspaper Layout', 'design'), ol('10', 'Newsmagazine Layout', 'design'), on('11', 'Press Law and Ethics', 'live'), on('12', 'Yearbook Copy/Caption: Sports', 'timed', { minutes: 90 }), on('13', 'Yearbook Copy/Caption: Academics', 'timed', { minutes: 90 }),
      on('14', 'Yearbook Copy/Caption: Clubs', 'timed', { minutes: 90 }), on('15', 'Yearbook Copy/Caption: Student Life', 'timed', { minutes: 90 }), ol('16', 'Yearbook Layout: Theme', 'design'), ol('17', 'Yearbook Layout: Inside Pages', 'design'),
      ol('18', 'Yearbook Cover/Endsheets', 'design'), ol('19', 'Literary Magazine: Layout', 'design'), on('20', 'Literary Magazine: Poetry', 'live'), on('21', 'Literary Magazine: Illustration', 'live'), on('22', 'Literary Magazine: Photography', 'live'),
      ol('23', 'Graphic Design: Logo', 'design'), ol('24', 'Graphic Design: Infographics', 'design'), ol('25', 'Graphic Design: Advertising', 'design'), ol('26', 'Graphic Design: Illustration', 'design'),
      ol('27', 'Themed Photo', 'photo'), ol('28', 'Sports Action Photography', 'photo'), ol('29', 'Sports Feature Photography', 'photo'), ol('30', 'Feature Photography', 'photo'), ol('31', 'General or Spot News Photography', 'photo'),
      ol('32', 'Photo Story', 'photo', { pieces: 5 }), ol('33', 'Portfolio', 'photo', { pieces: 5 }), ol('34', 'Portrait Photo', 'photo'), ol('35', 'First-Year Photo', 'photo'),
      ol('36', 'Broadcast News Story', 'video', { team: 2 }), ol('37', 'Broadcast Sports Story', 'video', { team: 2 }), ol('38', 'Broadcast Feature Story', 'video', { team: 2 }), ol('39', 'Broadcast Commercial/PSA', 'video', { team: 2 }),
      ol('40', 'Videography', 'video'), ol('41', 'Podcast', 'audio', { team: 2 }), on('42', 'Video Package Editing', 'video'), on('43', 'Online News Package', 'online', { team: 3 }), on('44', 'Broadcast Anchor', 'live'),
      on('45', 'Broadcast Newswriting', 'timed', { minutes: 60 }), on('46', 'Broadcast Package', 'video', { team: 2 }), ol('47', 'Reporter Reel', 'video'), ol('48', 'Person on the Street', 'video', { team: 2 }),
      on('49', 'Person on the Street', 'video', { team: 2 }), on('50', 'Convention Recap', 'video', { team: 3 })], { lead: 'J', fee: 30, common: { perSchool: 1, maxPer: 1 } })
  });
};
const jeaJHMS = y => shell({
  name: 'JEA Junior High/Middle School National Media Contest ' + y, conferences: ['Middle school', 'Junior high'], awards: Object.assign({}, AW.rateSEH, { rounds: 'Superior (medal) goes to no more than 10 percent of entries.' }),
  intro: 'Middle school and junior high students of JEA member advisers. $10 per entry. Each item goes in only one category. Photos need their published caption; broadcast entries need music and video licensing documentation.',
  cats: mk([['P1', 'News/Academic Photo and Caption', 'photo', { perSchool: 4 }], ['P2', 'Sports Action or Reaction Photo and Caption', 'photo', { perSchool: 4 }], ['P3', 'Student Life Photo and Caption', 'photo', { perSchool: 4 }],
    ['P4', 'Feature/Environmental Portrait Photo and Caption', 'photo', { perSchool: 4 }], ['Y1', 'Theme Package', 'design', { perSchool: 1 }], ['Y2A', 'Traditional Coverage Spread Design', 'design', { perSchool: 2 }],
    ['Y2B', 'Umbrella or Chronological Spread Design', 'design', { perSchool: 2 }], ['Y2C', 'Yearbook Specialty/Alternative Story Package', 'design', { perSchool: 2 }], ['Y3A', 'Opening Copy', 'story', { perSchool: 1 }],
    ['Y3B', 'Yearbook Sports Writing', 'story', { perSchool: 2 }], ['Y3C', 'Yearbook Writing', 'story', { perSchool: 2 }], ['N1A', 'Newspaper Front Page Design', 'design', { perSchool: 1 }], ['N1B', 'Newsmagazine Cover', 'design', { perSchool: 1 }],
    ['N2', 'Single Inside Page Design', 'design', { perSchool: 2 }], ['N3', 'Doubletruck/Two-Page Design', 'design', { perSchool: 2 }], ['N4', 'News Writing', 'story', { perSchool: 2 }], ['N5', 'Feature Writing', 'story', { perSchool: 2 }],
    ['N6', 'Editorial or Column', 'story', { perSchool: 2 }], ['N7', 'Review Writing', 'story', { perSchool: 2 }], ['N8', 'Sports Writing', 'story', { perSchool: 2 }], ['G1', 'Editorial Cartoon', 'design', { perSchool: 2 }],
    ['G2', 'Infographic', 'design', { perSchool: 2 }], ['G3', 'Illustration', 'design', { perSchool: 2 }], ['O1', 'Online Story Package', 'online', { perSchool: 3 }], ['B1', 'Broadcast News Story/Short Documentary (1:30-5:00)', 'video', { perSchool: 4 }],
    ['B2', 'Broadcast Feature Story (1:30-4:00)', 'video', { perSchool: 4 }], ['B3', 'Broadcast Sports Story (1:30-4:00)', 'video', { perSchool: 4 }], ['B4', 'PSA/Commercial (:30 or 1:00)', 'video', { perSchool: 4 }]], { fee: 10, common: { maxPer: 1 } })
});
const jeaJOY = y => shell({
  name: 'JEA National High School Journalist of the Year ' + y, conferences: ['State winner'], awards: { method: 'select', levels: ['National winner', 'Runner-up', 'Finalist'] },
  intro: 'Each state\'s Journalist of the Year sends a portfolio, usually a website, to compete nationally.',
  cats: mk([['', 'Journalist of the Year Portfolio', 'app', { perSchool: 1, maxPer: 1 }]])
});

/* ===================== SIPA ===================== */
const sipaPlace = { method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'], rounds: 'Awards are presented at the Sunday closing ceremony of the SIPA convention.' };
const sipaWriting = y => {
  const g = (grp, t, names, x) => names.map(n => ['', grp + ': ' + n, t, x]), port = grp => [['', grp + ': Portfolio', 'story', { pieces: 4 }], ['', grp + ': First-Year Portfolio', 'story', { pieces: 4 }]];
  return shell({
    name: 'SIPA\'s Best Writing Contest ' + y, conferences: ['SIPA member'], awards: sipaPlace,
    intro: 'Work published in the last year. $5 per entry, invoiced after the contest closes. Each student may enter a category once; staffs may enter as many students as they like. Media enter Newspaper or News Magazine categories, not both.',
    cats: mk([].concat(
      g('A/V', 'video', ['Academic', 'Feature', 'News', 'Personality Profile', 'Podcast', 'Public Service Announcement', 'Short Film', 'Sports']), port('A/V'),
      g('Literary Arts', 'story', ['Drama', 'Essay Non-fiction', 'Flash Fiction', 'Interview/Spotlight', 'Personal Essay/Memoir', 'Poetry: Formal Verse', 'Poetry: Free Verse', 'Fiction', 'Review', 'Satire', 'Song Lyrics/Music Composition']), port('Literary Arts'),
      g('Online', 'online', ['Alternative Storytelling', 'Blog', 'Column', 'Critical Review', 'Features', 'Investigative Story', 'News', 'Personality Feature', 'Sports Column', 'Sports Coverage', 'Sports Feature', 'Sports News']), port('Online'),
      g('Newspaper/Newsmagazine', 'story', ['Caption Writing', 'Critical Review', 'Editorial Column', 'Feature', 'Entertainment/Feature Column', 'Headline', 'Investigative Story', 'News', 'News Feature', 'Personality Profile', 'Sports Coverage', 'Sports Column', 'Sports Feature', 'Sports News', 'Staff Editorial']), port('Newspaper/Newsmagazine'),
      g('Yearbook', 'story', ['Academics', 'Alternative Storytelling', 'Captions', 'Community', 'Clubs/Organizations', 'Extended Captions', 'Headline', 'People', 'Sports', 'Student Life', 'Theme']), port('Yearbook'),
      g('Photo Cutlines', 'photo', ['Features', 'News', 'Sports'], { caption: 'full' }), [['', 'Photo Cutlines: Portfolio', 'photo', { pieces: 4, caption: 'full' }], ['', 'Photo Cutlines: First-Year Portfolio', 'photo', { pieces: 4, caption: 'full' }]]
    ), { fee: 5, common: { maxPer: 1 } })
  });
};
const sipaMedia = y => {
  const g = (grp, t, names, x) => names.map(n => ['', grp + ': ' + n, t, x]), port = (grp, t, k) => [['', grp + ': Portfolio', t, { pieces: k || 4 }], ['', grp + ': First-Year Portfolio', t, { pieces: k || 4 }]];
  return shell({
    name: 'SIPA\'s Best Media Contest ' + y, conferences: ['SIPA member'], awards: sipaPlace,
    intro: 'Design, visual and media work published in the last year. $5 per entry; three entries per category per staff. Files as PDF, Word, JPG or PNG; audio and video as links. Photo entries need captions. Generative AI isn\'t allowed.',
    cats: mk([].concat(
      g('Advertising', 'design', ['Community/Business Ad', 'Online Advertisement', 'Patrons Page', 'Senior Ad']),
      g('Art/Graphic/Illustration', 'design', ['Animated Cartoon', 'Animated Cartoon Series', 'Computer Art', 'Editorial Cartoon', 'Illustration', 'Infographic', 'Strip Cartoon']), port('Art/Graphic/Illustration', 'design'),
      g('Broadcast', 'video', ['Anchor', 'Commentary', 'Commercial', 'Graphics', 'Human Interest', 'Hype Video', 'Music Video', 'Nat Pack', 'News', 'Promo', 'Public Service Announcement', 'Reporter', 'Sports', 'Videography']), port('Broadcast', 'video'),
      g('Literary Arts Magazine', 'design', ['Cover', 'Drama Script Spread', 'Fiction Spread', 'Gallery Spread', 'Music Composition Package', 'Nonfiction Spread', 'Poetry Spread', 'Table of Contents']), port('Literary Arts Magazine', 'design'),
      g('News Magazine', 'design', ['Alternative Storytelling', 'Cover', 'Entertainment Package', 'Feature Package', 'Headline Package', 'News Package', 'OP/ED Package', 'Sports Package', 'Table of Contents']), port('News Magazine', 'design'),
      g('Newspaper', 'design', ['Alternative Storytelling', 'Front Page', 'Centerspread', 'Entertainment Page', 'Feature Page', 'Headline Package', 'News Page', 'OP/ED Page', 'Sports Page']), port('Newspaper', 'design'),
      g('Online', 'online', ['Graphics', 'Feature Package', 'News Package', 'Opinion Package', 'Photo Gallery', 'Sports Package', 'Videography']), port('Online', 'online'),
      g('Photography', 'photo', ['Academic', 'Club', 'Creative Group Shot', 'Environmental Portrait', 'First-Year Student', 'Illustration', 'Landscape', 'News', 'Sports', 'Sports Reaction', 'Student Life'], { caption: 'name' }), port('Photography', 'photo', 5),
      g('Podcast', 'audio', ['News', 'Sports', 'Features']), port('Podcast', 'audio'),
      g('Social Media', 'online', ['Breaking News', 'Feature Storytelling', 'Promotion', 'Sports Coverage']), port('Social Media', 'online', 10),
      g('Yearbook', 'design', ['Academic Spread', 'Alternative Copy', 'Club Spread', 'Cover', 'End Sheets', 'Headline Package', 'Index Spread', 'Opening Spread', 'People Spread', 'Profile Spread', 'Section Divider', 'Sports Spread', 'Student Life Spread', 'Title Page']), port('Yearbook', 'design')
    ), { fee: 5, common: { perSchool: 3 } })
  });
};
const sipaOnsite = y => shell({
  name: 'SIPA Convention On-site Competitions ' + y, conferences: ['SIPA member'], awards: { method: 'place', levels: ['1st', '2nd', '3rd'], rounds: 'Winners announced at the Sunday awards program.' },
  intro: 'Team prompts are released Friday evening and due Saturday at 1 p.m. Two teams per school in each team competition.',
  cats: mk([['', 'Team On-site: Broadcast (teams of 2)', 'video', { fee: 30, team: 2 }], ['', 'Team On-site: Literary Magazine (teams of up to 4)', 'design', { fee: 50, team: 4 }], ['', 'Team On-site: Newsprint (teams of up to 4)', 'design', { fee: 50, team: 4 }],
    ['', 'Team On-site: Online Media (teams of up to 4)', 'online', { fee: 50, team: 4 }], ['', 'Team On-site: Photography (teams of 2)', 'photo', { fee: 30, team: 2, pieces: 8 }], ['', 'Team On-site: Video Recap (teams of 1-3)', 'video', { fee: 30, team: 3 }],
    ['', 'Team On-site: Yearbook (teams of up to 4)', 'design', { fee: 50, team: 4 }], ['', 'Quiz Bowl (teams of up to 4)', 'live', { fee: 50, team: 4, perSchool: 4 }], ['', 'Anchor Competition', 'live', { fee: 20, perSchool: 4 }],
    ['', 'Best of Show at SIPA: Broadcast', 'video', { fee: 20, perSchool: 1, onsite: false }], ['', 'Best of Show at SIPA: Online', 'online', { fee: 20, perSchool: 1, onsite: false }], ['', 'Best of Show at SIPA: Literary-Arts Magazine', 'pub', { fee: 20, perSchool: 1, onsite: false }],
    ['', 'Best of Show at SIPA: News Magazine', 'pub', { fee: 20, perSchool: 1, onsite: false }], ['', 'Best of Show at SIPA: Newspaper', 'pub', { fee: 20, perSchool: 1, onsite: false }], ['', 'Best of Show at SIPA: Yearbook', 'pub', { fee: 20, perSchool: 1, onsite: false }]], { common: { perSchool: 2, maxPer: 1, onsite: true } })
});
const sipaEval = y => shell({
  name: 'SIPA Media Evaluations and Scroggins Award ' + y, conferences: ['SIPA member'],
  awards: { method: 'rate', levels: ['All-Southern', 'Superior', 'Excellent', 'Merit'], rounds: 'Only All-Southern programs can win a Scroggins Award: Best of South.' },
  intro: 'Feedback from JEA-certified judges. $80 for a full critique. Broadcast, newsprint and online materials are due Dec. 15; literary-arts magazines and yearbooks June 15. Print media also mail physical copies.',
  cats: mk([['', 'Broadcast (links to two shows, 20 min. total)', 'video', { pieces: 2 }], ['', 'Literary-Arts Magazine', 'pub'], ['', 'Newsprint (two issues)', 'pub', { pieces: 2 }], ['', 'Online', 'online'], ['', 'Yearbook', 'pub']], { fee: 80, common: { perSchool: 1, maxPer: 1 } })
});
const sipaChallenge = y => shell({
  name: 'SIPA Media Challenge, Fall ' + y, conferences: US, awards: { method: 'select', levels: ['Winner'], rounds: 'One winner per month gets a $50 gift card and is featured by SIPA.' },
  intro: 'One contest a month for middle and high school journalists. One entry per student per contest, uploaded or linked. No generative AI; edited photos are fine. Free.',
  cats: mk([['', 'September: Photography', 'photo', { maxPer: 1 }], ['', 'October: Instagram Reel', 'online', { maxPer: 1 }], ['', 'November: Creative Writing (prose or poetry)', 'story', { maxPer: 1 }]])
});

/* ===================== Quill and Scroll ===================== */
const qsPoints = { method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'], points: [5, 4, 3, 1], sweeps: 'Blue and Gold Award' };
const qsWVM = y => shell({
  name: 'Quill and Scroll Writing, Visual, Multimedia Contest ' + y, conferences: US, awards: Object.assign({}, qsPoints, { rounds: 'Points (5, 4, 3, 1) decide a Blue and Gold winner for each class and the top three in Writing, Photo and Multimedia.' }),
  intro: 'All digital. Each entry is a single link (URL, folder or PDF); no Google Docs for writing entries. $8 per entry.',
  cats: mk([['1', 'News Writing'], ['2', 'DEI, Social Justice Writing'], ['3', 'Feature Writing'], ['4', 'Profile Writing'], ['5', 'Staff Editorial Writing'], ['6', 'Review Writing'], ['7', 'Column Writing: Non Sports'], ['8', 'Sports Column Writing'],
    ['9', 'In-Depth Reporting/Individual Writing'], ['10', 'In-Depth Reporting/Team Writing', 'story', { team: 5 }], ['11', 'Sports Feature Writing'], ['12', 'Sports Game/Event Coverage'], ['13', 'Political Writing'], ['14', 'Health, Science, and Agriculture Writing'],
    ['15', 'Climate and Environment Writing'], ['16', 'News Feature Photography', 'photo'], ['17', 'Sports Action Photography', 'photo'], ['18', 'Sports Reaction Photography', 'photo'], ['19', 'Photo Illustration', 'photo'], ['20', 'Photo Slideshow', 'online'],
    ['21', 'Profile or Environmental Portrait', 'photo'], ['22', 'Editorial Cartoon', 'design'], ['23', 'Informational Graphic', 'design'], ['24', 'News Magazine Front Page Design', 'design'], ['25', 'Newspaper Front Page Design', 'design'],
    ['26', 'Features Page(s) Design, Single Page', 'design'], ['27', 'Features Page(s) Design, Two-Page Spread', 'design'], ['28', 'Sports Page(s) Design', 'design'], ['29', 'Editorial Page(s) Design', 'design'], ['30', 'Video News Package', 'video'],
    ['31', 'Video Sports Package', 'video'], ['32', 'Video Features Package', 'video'], ['33', 'Video DEI, Social Justice Reporting', 'video'], ['34', 'Documentary Video', 'video'], ['35', 'Audio Podcast: Single Episode', 'audio'],
    ['36', 'Interactive Informational Graphic', 'online'], ['37', 'News Show', 'video'], ['38', 'Multimedia Feature/News Package', 'online'], ['39', 'Multimedia Sports Package', 'online'], ['40', 'Multimedia Opinion Package', 'online'],
    ['MS1', 'Middle School Writing'], ['MS2', 'Middle School Visual', 'photo'], ['MS3', 'Middle School Multimedia', 'online']].map(x => [x[0], x[1], x[2] || 'story', x[3]]), { lead: 'W', fee: 8, common: { accept: 'link' } })
});
const qsYEC = y => shell({
  name: 'Quill and Scroll Yearbook Excellence Contest ' + y, conferences: ['Class A', 'Class B', 'Middle school'], awards: Object.assign({}, qsPoints),
  intro: 'A digital contest. Share each entry as a link anyone can view: a PDF of the spread, plus the original JPEG for photo categories. $8 per entry.',
  cats: mk([['1', 'Theme Development'], ['2', 'Cover Design'], ['3', 'Student Life Spread'], ['4', 'Academics Spread'], ['5', 'Clubs or Organizations Spread'], ['6', 'Sports Spread'], ['7', 'Performing Arts Spread'], ['8', 'People (Panel) Spread'],
    ['9', 'Profile Spread'], ['10', 'Graphic Design Spread'], ['11', 'News/Current Events Spread'], ['12', 'Beginning Designer'], ['13', 'Headline Writing and Design', 'story'], ['14', 'Caption Writing', 'story'], ['15', 'Personality Profiles', 'story'],
    ['16', 'Sports Feature Writing', 'story'], ['17', 'Academics Writing', 'story'], ['18', 'Clubs or Organizations Writing', 'story'], ['19', 'Performing Arts Writing', 'story'], ['20', 'Student Life Writing', 'story'], ['21', 'Alternative Story Form', 'story'],
    ['22', 'News/Current Events Writing', 'story'], ['23', 'Theme Copy', 'story'], ['24', 'Beginning Writer', 'story'], ['25', 'Social Media Journalist Writer', 'online', { pieces: 7 }], ['26', 'Sports Action Photo', 'photo'], ['27', 'Sports Feature Photo', 'photo'],
    ['28', 'Feature/Student Life Photo', 'photo'], ['29', 'Academic Photo', 'photo'], ['30', 'Clubs or Organizations Photo', 'photo'], ['31', 'Performing Arts Photo', 'photo'], ['32', 'Theme Photo', 'photo'], ['33', 'News/Current Events Photo', 'photo'],
    ['34', 'Portrait Photography', 'photo'], ['35', 'Photo Illustration', 'photo'], ['36', 'Photo Essay', 'photo'], ['37', 'Beginning Photographer', 'photo'], ['38', 'Middle School Design'], ['39', 'Middle School Writing', 'story'], ['40', 'Middle School Photography', 'photo']].map(x => [x[0], x[1], x[2] || 'design', x[3]]), { lead: 'Y', fee: 8, common: { accept: 'both' } })
});
const qsPSJA = y => shell({
  name: 'PSJA Journalism Contest (with Quill and Scroll) ' + y, conferences: ['PSJA member', 'Non-member'], awards: Object.assign({}, qsPoints, { method: 'place', rounds: 'A portfolio contest: it rewards a pattern of excellence over the year. Points decide the Blue and Gold Award.' }),
  intro: 'For private and independent schools. $20 per entry for PSJA members, $25 for non-members. Add the rest of this year\'s categories from PSJA\'s entry spreadsheet.',
  cats: mk([['', 'Editorial Leadership', 'app', { team: 5, rules: 'A letter on managing the newsroom plus at least five examples of work that came from it.' }], ['', 'New Writer of the Year', 'story', { pieces: 3 }]], { fee: 20 })
});

/* ===================== CSPA ===================== */
const cspaGC = y => {
  const N = ['News writing', 'In-depth news/feature story', 'Editorial writing', 'Personal opinion: On-campus issues', 'Personal opinion: Off-campus issues', 'General or humor commentary', 'Sports commentary', 'First-person experience', 'Sports news', 'Sports features', 'News feature', 'Personality profile', 'General feature', 'Cultural feature', 'Entertainment reviews', 'Headline writing', 'Caption writing', 'Briefs writing', 'Sidebar writing', 'Alternative Story Form'];
  const NV = ['Art/illustration: Hand-drawn', 'Computer generated art/illustration', 'Art/illustration: Portfolio of work', 'Cartoons', 'Cartoon Portfolio of work', 'Photo story', 'Single spot news photograph', 'Single feature photograph', 'Single sports photograph', 'Photo illustration', 'Photography Portfolio of work', 'Photo Illustration: Portfolio of work', 'Informational graphics', 'Newsmagazine Cover', 'Page One Design', 'News Page Design', 'Editorial Page Design', 'Op-Ed or News Analysis Page Design', 'Feature Page Design', 'Sports Page Design', 'Cultural Feature', 'Alternative Story Presentation', 'Design Portfolio of work', 'Photo layout: Full page', 'Photo layout: Portfolio of work', 'Single Subject News or Feature Package, Single Page Design', 'Single Subject News or Feature Package, Double-truck (two facing pages)'];
  const M = ['Open (free) form poetry', 'Closed (traditional) form poetry', 'Experimental Fiction', 'Traditional Fiction', 'Essays', 'Humor', 'Non-fiction article', 'Non-fiction interview', 'Non-fiction column', 'Alternative Story Form'];
  const MV = ['Cover design: Literary or Literary/Art Magazine', 'Cover design: General or Feature Magazine', 'Table of contents page', 'Use of typography on one page or spread', 'Use of a designed or art headline', 'Single illustration: hand-drawn', 'Single illustration: computer generated', 'Portfolio Illustration', 'Photography: Single Artistic photograph', 'Photography: Single News feature photograph', 'Photography: Portfolio of work', 'Photo illustration', 'Photo Illustration: Portfolio of work', 'Informational graphics', 'Design of a single spread', 'Design Multi-page presentation', 'Design portfolio', 'Single Subject Feature Package, Single Page Design', 'Single Subject Feature Package, Double-truck (two facing pages)'];
  const Y = ['Feature writing: Student Life', 'Sports reporting', 'Sports feature writing', 'Academic writing', 'Organization/Greek writing', 'Personality profile', 'Sidebar Writing', 'Headline writing', 'Caption/cutline writing', 'Alternative Story Form'];
  const YV = ['Theme and concept', 'Cover design', 'End sheets', 'Title page', 'Table of contents', 'Sports action photo', 'Sports feature photo', 'Academic photo', 'Feature photo', 'Photo illustration: single image', 'Photo portfolio', 'Index', 'Informational Graphics: single', 'Informational Graphics: Portfolio', 'Opening and closing spread design', 'Division page design', 'Feature presentation', 'Student Life spread: one spread', 'Sports spread: one spread', 'Academic spread: one spread', 'People spread with mug photos', 'People spreads without mug photos: one spread', 'Organization or Greeks spread: one spread', 'Design portfolio'];
  const DM = ['Breaking news', 'Secondary coverage', 'News writing (planned news)', 'News feature', 'In-depth news/feature story', 'Editorial writing', 'Personal opinion: On-campus issues', 'Personal opinion: Off-campus issues', 'General or humor commentary', 'First-person experience', 'Sports news', 'Sports features', 'Personality profile', 'General feature', 'Entertainment reviews',
    'Single spot news photograph', 'Single feature photograph', 'Single sports photograph', 'Photo illustration', 'Photography Portfolio of work', 'Computer generated art/illustration', 'Cartoons', 'Informational graphics', 'Photo slideshow', 'Podcast', 'Interactive graphic', 'Video PSA', 'Video News Package', 'Video Feature Package', 'Video Documentary',
    'Digital Magazine: Open (free) form poetry', 'Digital Magazine: Closed (traditional) form poetry', 'Digital Magazine: Experimental Fiction', 'Digital Magazine: Traditional Fiction', 'Digital Magazine: Non-fiction article', 'Digital Magazine: Non-fiction interview'];
  const z = n => String(n).padStart(2, '0'), isPort = n => /portfolio/i.test(n);
  const vis = n => /photo|photograph/i.test(n) && !/layout|design/i.test(n) ? 'photo' : 'design';
  const dmType = (n, i) => i < 15 || i >= 30 ? 'online' : i < 23 ? 'online' : i === 24 ? 'audio' : i >= 26 ? 'video' : 'online';
  const list = [].concat(N.map((n, i) => ['N' + z(i + 1), n, 'story']), NV.map((n, i) => ['N' + z(i + 21), n, vis(n)]), M.map((n, i) => ['M' + z(i + 1), n, 'story']), MV.map((n, i) => ['M' + z(i + 11), n, vis(n)]),
    Y.map((n, i) => ['Y' + z(i + 1), n, 'story']), YV.map((n, i) => ['Y' + z(i + 11), n, vis(n)]), DM.map((n, i) => ['DM' + z(i + 1), n, dmType(n, i)])).map(([c, n, t]) => [c, n, t, isPort(n) ? { pieces: 6 } : undefined]);
  return shell({
    name: 'CSPA Gold Circle Awards ' + y, conferences: US.concat(['College']), awards: { method: 'place', levels: ['1st', '2nd', '3rd', 'Certificate of Merit'], rounds: 'Up to three Certificates of Merit per category.' },
    intro: 'Open to CSPA members; membership covers up to 30 entries. Print entries as complete-page PDFs (spreads as one page); Digital Media entries as working links. Portfolios take three to six pieces.',
    cats: mk(list)
  });
};
const cspaCrown = y => {
  const types = ['Print News', 'Digital News', 'Hybrid News', 'Print General Magazine', 'Digital General Magazine', 'Hybrid General Magazine', 'Print Literary-Art Magazine', 'Digital Literary-Art Magazine', 'Hybrid Literary-Art Magazine', 'Print Yearbook'];
  return shell({
    name: 'CSPA Crown Awards ' + y, conferences: US.concat(['College']), awards: { method: 'select', levels: ['Gold Crown', 'Silver Crown'], rounds: 'Judges name finalists in a head-to-head comparison; every finalist gets a Gold or Silver Crown. There is no set number of awards.' },
    intro: 'For CSPA members. Send six issues of a high school print newspaper, one copy of a magazine or last year\'s yearbook; digital media send a working link.',
    cats: mk(types.map(n => ['', n, /Digital/.test(n) ? 'online' : 'pub', { pieces: /Print News/.test(n) ? 6 : 1 }]), { common: { perSchool: 1, maxPer: 1 } })
  });
};
const cspaMedalist = y => shell({
  name: 'CSPA Medalist Critiques ' + y, conferences: US,
  awards: { method: 'score', max: 1000, cutoffs: [800, 600, 0], levels: ['Gold Medalist (800-1,000)', 'Silver Medalist (600-799)', 'Bronze Medalist (below 600)'], rounds: 'Scored against the CSPA critique standards; results have no bearing on Crown judging.' },
  intro: 'A written critique for CSPA members\' print or online media, with specific advice on how to improve.',
  cats: mk([['', 'Newspaper or Newsmagazine', 'pub'], ['', 'Online News Site', 'online'], ['', 'Magazine', 'pub'], ['', 'Literary-Art Magazine', 'pub'], ['', 'Yearbook', 'pub']], { common: { perSchool: 1, maxPer: 1 } })
});

/* ===================== NSPA ===================== */
const nspaIA = y => {
  const t = (grp, names, type, x) => names.map(n => ['', grp + ': ' + n, type, x]);
  return shell({
    name: 'NSPA Individual Awards ' + y, conferences: ['High school'], schoolFee: 99,
    awards: { method: 'select', levels: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'], rounds: 'Finalists are named in September. Winners are announced at the fall convention: a plaque for first, certificates for second through tenth.' },
    intro: '$99 per media outlet, plus NSPA membership. Two entries per category unless noted. Work must be published in the NSPA-member outlet. Teams of up to five.',
    cats: mk([].concat(
      t('Broadcast Story of the Year', ['News', 'Feature', 'Sports', 'Commentary'], 'video'),
      t('Cartoon of the Year', ['Comic Strip/Panel', 'Editorial Cartoon'], 'design', { accept: 'both' }),
      t('Design of the Year', ['Newspaper Front Page', 'Newspaper Page/Spread', 'Newsmagazine Cover', 'Newsmagazine Page/Spread', 'Magazine Cover', 'Magazine Page/Spread', 'Yearbook Spread', 'Informational Graphic', 'Illustration', 'Artwork'], 'design', { accept: 'both' }),
      [['', 'Design of the Year: Yearbook Theme Package', 'design', { perSchool: 1 }]],
      t('Digital Story of the Year', ['Multimedia News', 'Multimedia Feature', 'Multimedia Sports', 'Photo Slideshow', 'Interactive Graphic', 'Podcast', 'Blog'], 'online'),
      t('Photo of the Year', ['News', 'Feature', 'Sports Game/Action', 'Sports Feature', 'Environmental Portrait'], 'photo', { caption: 'full' }),
      t('Story of the Year', ['News', 'Feature', 'Sports', 'Editorial', 'Opinion', 'Creative Writing'], 'story'),
      [['', 'Diversity, Equity & Inclusion Reporting', 'story', { perSchool: 0 }], ['', 'Reporting on Systemic Change', 'story', { perSchool: 0 }], ['', 'Local Climate Change Reporting', 'story', { perSchool: 0 }]],
      t('Portfolio of the Year', ['Artist', 'Broadcast Journalist', 'Designer', 'Marketer', 'Multimedia Journalist', 'Photojournalist', 'Writer'], 'app', { perSchool: 1 }),
      t('Best Use of Social Media', ['Social Media Reporting', 'Social Media Promotion'], 'design', { perSchool: 1 })
    ), { common: { perSchool: 2, maxPer: 1, team: 5 } })
  });
};
const nspaIAMS = y => shell({
  name: 'NSPA Junior High/Middle School Individual Awards ' + y, conferences: ['Middle school'], awards: { method: 'select', levels: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'] },
  intro: 'Two entries per outlet in each category.',
  cats: mk([['', 'Design: Literary Arts Magazine', 'design'], ['', 'Design: Newspaper/Newsmagazine', 'design'], ['', 'Design: Yearbook', 'design'], ['', 'Photojournalism: Feature Photo', 'photo'], ['', 'Photojournalism: Sports Photo', 'photo'],
    ['', 'Story: Broadcast', 'video'], ['', 'Story: Multimedia', 'online'], ['', 'Story: News', 'story'], ['', 'Story: Feature', 'story']], { common: { perSchool: 2, maxPer: 1 } })
});
const nspaPacemaker = y => shell({
  name: 'NSPA Pacemakers ' + y, conferences: US, awards: { method: 'select', levels: ['Pacemaker', 'Finalist'], rounds: 'Entries compete head to head, judged as a whole with no rubric or written critique. Finalists are named first.' },
  intro: 'Free with NSPA membership. Newspaper, broadcast and specialty magazine winners are announced in the fall; literary arts magazine, website and yearbook in the spring.',
  cats: mk([['', 'Broadcast News', 'video'], ['', 'Newspaper/Newsmagazine', 'pub', { pieces: 3 }], ['', 'Specialty Magazine', 'pub'], ['', 'Literary Arts Magazine', 'pub'], ['', 'Website', 'online'], ['', 'Yearbook', 'pub']], { common: { perSchool: 1, maxPer: 1 } })
});
const nspaBOS = y => shell({
  name: 'NSPA Best of Show ' + y, conferences: ['High school', 'Middle school'], awards: { method: 'rank', levels: ['Best of Show', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'], rounds: 'Ranked, with no critiques. A category needs at least five entries.' },
  intro: '$30 per entry, open to NSPA members with students at the convention. Staff Recognition entries are turned in at the convention (one per category); Individual Recognition entries are sent in ahead, as many as you like.',
  cats: mk([['', 'Staff: Print News', 'pub', { onsite: true, perSchool: 1 }], ['', 'Staff: Literary Arts Magazine', 'pub', { onsite: true, perSchool: 1 }], ['', 'Staff: Specialty Magazine', 'pub', { onsite: true, perSchool: 1 }],
    ['', 'Staff: Yearbook', 'pub', { onsite: true, perSchool: 1 }], ['', 'Staff: Broadcast News Program', 'video', { perSchool: 1 }], ['', 'Staff: Website', 'online', { perSchool: 1 }],
    ['', 'Individual: Broadcast News Story', 'video'], ['', 'Individual: Broadcast Feature Story', 'video'], ['', 'Individual: Broadcast Sports Story', 'video'], ['', 'Individual: Editorial Leadership', 'app', { team: 1 }],
    ['', 'Individual: Design: Magazine', 'design'], ['', 'Individual: Design: Newspaper/Newsmagazine', 'design'], ['', 'Individual: Design: Yearbook', 'design'], ['', 'Individual: Feature Photo', 'photo', { caption: 'full' }],
    ['', 'Individual: Sports Photo', 'photo', { caption: 'full' }], ['', 'Individual: News Story', 'story'], ['', 'Individual: Feature Story', 'story'], ['', 'Individual: Sports Story', 'story'], ['', 'Individual: Diversity, Equity & Inclusion', 'story']], { fee: 30, common: { team: 5, maxPer: 1 } })
});
const nspaClips = y => shell({
  name: 'NSPA Clips & Clicks ' + y + '-' + String(+y + 1).slice(2), conferences: US, awards: { method: 'place', levels: ['1st', '2nd', '3rd', '4th', '5th', 'Honorable mention'], sweeps: 'Clips & Clicks Sweepstakes', rounds: 'Fall and spring results decide the annual Sweepstakes for the outlet with the most and highest winners.' },
  intro: '$10 per entry, no limit. Any student on an NSPA-member staff; shared bylines up to five students. Photo entries without captions are disqualified.',
  cats: mk([['1A', 'Broadcast News Story', 'video'], ['1B', 'Broadcast Feature Story', 'video'], ['1C', 'Broadcast Sports Story', 'video'], ['1D', 'Broadcast Commentary', 'video'], ['2A', 'Newspaper/Newsmagazine Front Page', 'design'],
    ['2B', 'Newspaper/Newsmagazine Page/Spread', 'design'], ['2C', 'Magazine Cover', 'design'], ['2D', 'Magazine Page/Spread', 'design'], ['2E', 'Yearbook Spread', 'design'], ['2F', 'Informational Graphic', 'design', { accept: 'both' }],
    ['3A', 'News Photo', 'photo', { caption: 'full' }], ['3B', 'Feature Photo', 'photo', { caption: 'full' }], ['3C', 'Sports Photo', 'photo', { caption: 'full' }], ['4A', 'News Story'], ['4B', 'Feature Story'], ['4C', 'Sports Story'], ['4D', 'Editorial'], ['4E', 'Opinion']].map(x => [x[0], x[1], x[2] || 'story', x[3]]), { fee: 10, common: { team: 5 } })
});
const nspaCritique = y => shell({
  name: 'NSPA Critique ' + y, conferences: US, awards: { method: 'score', levels: ['All-American', 'First Class', 'Second Class', 'Third Class'], rounds: 'Scores across sections set the rating. All-American also needs four Marks of Distinction.' },
  intro: 'A written critique of a full year of your student media, from an experienced judge.',
  cats: mk([['', 'Newspaper/Newsmagazine', 'pub', { pieces: 3 }], ['', 'Yearbook', 'pub'], ['', 'Website', 'online'], ['', 'Broadcast', 'video'], ['', 'Magazine', 'pub'], ['', 'Literary Arts Magazine', 'pub']], { common: { perSchool: 1, maxPer: 1 } })
});

/* ===================== the list hosts pick from ===================== */
const TEMPLATES = [
  ['virtual', 'meet', 'Virtual journalism meet', 'UIL writing, design and photo contests with windows, prompts and uploads (the Caney Creek format).', y => Object.assign(TL.virtualMeetTemplate(y), { divisions: [], schoolFee: 0, awards: AW.placeHM })],
  ['blank', 'meet', 'Blank contest', 'Start empty and add your own contests.', y => Object.assign(TL.blankTemplate(y), { divisions: [], schoolFee: 0, awards: AW.placeHM })],
  ['uil-meet', 'uil', 'UIL journalism meet', 'News, feature, editorial, headline writing and copy editing for invitational, district, regional or state meets.', uilMeet],
  ['ilpc-yb', 'ilpc', 'Yearbook IAAs', '26 categories from last year\'s book.', ilpcYB],
  ['ilpc-cy', 'ilpc', 'Current Year Yearbook IAAs', '9 categories from this year\'s book.', ilpcCY],
  ['ilpc-print', 'ilpc', 'Print News IAAs', '31 categories, two entries each.', ilpcPrint],
  ['ilpc-online', 'ilpc', 'Online News IAAs', '28 categories, links to your site.', ilpcOnline],
  ['ilpc-broadcast', 'ilpc', 'Broadcast IAAs', '17 video categories with time limits.', ilpcBroadcast],
  ['ilpc-ratings', 'ilpc', 'Ratings and Star Awards', 'Publication critiques for yearbook, print, online, broadcast and social media.', ilpcRatings],
  ['ilpc-leaders', 'ilpc', 'Student Leaders of the Year', 'Editor, photo editor and video producer awards.', ilpcLeaders],
  ['atpi-fall', 'atpi', 'Fall Contest', '33 photo and video categories, three images per student, by division.', atpiFall],
  ['atpi-top', 'atpi', 'Top Program (spring portfolios)', '10-image school portfolios in eight categories.', atpiTop],
  ['atpi-rising', 'atpi', 'Rising Star Program (spring portfolios)', 'Portfolio practice before Top Program.', atpiRising],
  ['atpi-video', 'atpi', 'Top Video Program', 'Seven video categories, two videos each.', atpiVideo],
  ['atpi-winter', 'atpi', 'Winter Conference contests', 'Pre-conference uploads, on-site shoots, video, scavenger hunt and portfolio reviews.', atpiWinter],
  ['atpi-social', 'atpi', 'Social Media Contests', 'Monthly themes; students and teachers send links to their posts.', atpiSocial],
  ['taje-yb', 'taje', 'Best in Texas: Yearbook', '36 categories in concept, copy, design, photo and portfolio.', tajeYB],
  ['taje-news', 'taje', 'Best in Texas: News and Broadcast', '74 broadcast, print and online categories.', tajeNews],
  ['taje-ff', 'taje', 'Fall Fiesta contests', 'On-site writing, design, photo and video, plus uploaded photo, video and podcast contests.', tajeFF],
  ['taje-bos', 'taje', 'Fall Fiesta Best of Show', 'Broadcast, print, online, literary magazine and yearbook.', tajeBOS],
  ['taje-joy', 'taje', 'Texas Journalist of the Year', 'Senior portfolios.', tajeJOY],
  ['jea-nsmc', 'jea', 'National Student Media Contests', 'All 50 on-site and online contests.', jeaNSMC],
  ['jea-jhms', 'jea', 'Junior High/Middle School National Media Contest', '28 categories with per-school limits.', jeaJHMS],
  ['jea-joy', 'jea', 'National High School Journalist of the Year', 'State winners\' portfolios.', jeaJOY],
  ['sipa-writing', 'sipa', 'SIPA\'s Best Writing Contest', '72 writing categories across A/V, literary arts, online, newsprint, yearbook and photo cutlines.', sipaWriting],
  ['sipa-media', 'sipa', 'SIPA\'s Best Media Contest', 'Design, broadcast, photo, podcast, social media and yearbook categories.', sipaMedia],
  ['sipa-onsite', 'sipa', 'Convention on-site competitions', 'Team on-site production, quiz bowl, anchor and Best of Show at SIPA.', sipaOnsite],
  ['sipa-eval', 'sipa', 'Media Evaluations and Scroggins Award', 'All-Southern, Superior, Excellent and Merit ratings.', sipaEval],
  ['sipa-challenge', 'sipa', 'SIPA Media Challenge', 'Monthly photo, reel and creative writing contests.', sipaChallenge],
  ['qs-wvm', 'qs', 'Writing, Visual, Multimedia Contest', '43 categories; points decide the Blue and Gold Award.', qsWVM],
  ['qs-yec', 'qs', 'Yearbook Excellence Contest', '40 design, writing and photo categories.', qsYEC],
  ['qs-psja', 'qs', 'PSJA Journalism Contest', 'Private and independent schools.', qsPSJA],
  ['cspa-gc', 'cspa', 'Gold Circle Awards', 'All 146 News, Magazine, Yearbook and Digital Media categories.', cspaGC],
  ['cspa-crown', 'cspa', 'Crown Awards', 'Print, digital and hybrid publications.', cspaCrown],
  ['cspa-medalist', 'cspa', 'Medalist Critiques', 'Scored critiques: Gold, Silver and Bronze Medalist.', cspaMedalist],
  ['nspa-ia', 'nspa', 'Individual Awards (high school)', 'Story, photo, design, broadcast, digital, cartoon, portfolio and social media of the year.', nspaIA],
  ['nspa-ia-ms', 'nspa', 'Individual Awards (middle school)', 'Nine design, photo and story contests.', nspaIAMS],
  ['nspa-pacemaker', 'nspa', 'Pacemakers', 'Broadcast, newspaper, magazines, website and yearbook.', nspaPacemaker],
  ['nspa-bos', 'nspa', 'Best of Show', 'Staff and individual recognition at the convention.', nspaBOS],
  ['nspa-clips', 'nspa', 'Clips & Clicks', '18 categories each semester, with a sweepstakes.', nspaClips],
  ['nspa-critique', 'nspa', 'Critique (All-American)', 'Scored critiques of a year of student media.', nspaCritique]
].map(([key, org, name, blurb, make]) => ({ key, org, name, blurb, make }));

function templateList() { return TEMPLATES.map(t => ({ key: t.key, org: t.org, orgName: ORGS[t.org], name: t.name, blurb: t.blurb, count: t.make(2027).cats.length })); }
function makeTemplate(key, year) {
  const t = TEMPLATES.find(x => x.key === key) || TEMPLATES[0], y = +year || new Date().getFullYear() + 1;
  return Object.assign(t.make(y), { org: t.org, template: t.key });
}

if (typeof module !== 'undefined') module.exports = { ORGS, templateList, makeTemplate };
