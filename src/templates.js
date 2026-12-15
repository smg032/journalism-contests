/* Ready-made contests for each journalism group, built from each group's published rules (checked Dec. 2026).
   Shared by the browser and the server. Hosts can change anything after they create a contest. */
const TL = typeof L !== 'undefined' ? L : require('./logic.js');

const ORGS = { uil: 'UIL', ilpc: 'ILPC', atpi: 'ATPI', taje: 'TAJE', meet: 'Virtual meets' };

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
  ['taje-joy', 'taje', 'Texas Journalist of the Year', 'Senior portfolios.', tajeJOY]
].map(([key, org, name, blurb, make]) => ({ key, org, name, blurb, make }));

function templateList() { return TEMPLATES.map(t => ({ key: t.key, org: t.org, orgName: ORGS[t.org], name: t.name, blurb: t.blurb, count: t.make(2027).cats.length })); }
function makeTemplate(key, year) {
  const t = TEMPLATES.find(x => x.key === key) || TEMPLATES[0], y = +year || new Date().getFullYear() + 1;
  return Object.assign(t.make(y), { org: t.org, template: t.key });
}

if (typeof module !== 'undefined') module.exports = { ORGS, templateList, makeTemplate };
