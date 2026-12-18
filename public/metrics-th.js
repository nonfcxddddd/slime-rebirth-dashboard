// Thai copy for every number on the dashboard: what it means and which direction is good.
// unit: count | percent (API gives a fraction, 0.087 = 8.7%) | minutes | hours | robux | usd | fps | ms | days
// better: 'up' (higher is good) | 'down' (lower is good)

export const METRICS = {
  // ---- players ----
  DailyActiveUsers: { name: 'ผู้เล่นต่อวัน (DAU)', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่เข้าเล่นอย่างน้อย 1 ครั้งในวันนั้น ตัวเลขหลักที่บอกว่าเกมใหญ่แค่ไหน' },
  MonthlyActiveUsers: { name: 'ผู้เล่นต่อเดือน (MAU)', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่เข้าเล่นอย่างน้อย 1 ครั้งใน 30 วันล่าสุด' },
  Visits: { name: 'จำนวนครั้งที่เข้าเกม', unit: 'count', better: 'up',
    desc: 'นับทุกครั้งที่มีคนกดเข้าเกม คนเดียวเข้าหลายครั้งก็นับหลายครั้ง' },
  AveragePlayTimeMinutesPerDAU: { name: 'เวลาเล่นต่อคนต่อวัน', unit: 'minutes', better: 'up',
    desc: 'ผู้เล่น 1 คนเล่นเฉลี่ยกี่นาทีต่อวัน ยิ่งนานแปลว่าเกมมีอะไรให้ทำ' },
  AverageSessionLengthMinutes: { name: 'เล่นต่อรอบนานเท่าไหร่', unit: 'minutes', better: 'up',
    desc: 'เข้าเกม 1 ครั้งอยู่นานกี่นาทีก่อนออก' },
  TotalPlayTimeHours: { name: 'ชั่วโมงเล่นรวมต่อวัน', unit: 'hours', better: 'up',
    desc: 'เวลาเล่นของผู้เล่นทุกคนรวมกันในวันนั้น' },
  DauMauStickiness: { name: 'ความติดเกม (DAU/MAU)', unit: 'percent', better: 'up',
    desc: 'ในผู้เล่นรายเดือนทั้งหมด มีกี่ % ที่เข้ามาเล่นในแต่ละวัน ยิ่งสูงแปลว่าคนกลับมาเล่นบ่อย' },
  ForwardD1Retention: { name: 'กลับมาเล่นวันถัดไป (D1)', unit: 'percent', better: 'up',
    desc: 'ผู้เล่นใหม่กี่ % ที่กลับมาเล่นอีกในวันรุ่งขึ้น ตัวเลขนี้บอกว่าประสบการณ์วันแรกดีแค่ไหน และ Roblox ใช้ตัดสินว่าจะโปรโมตเกมบนหน้าแรกไหม' },
  ForwardD7Retention: { name: 'กลับมาเล่นหลัง 7 วัน (D7)', unit: 'percent', better: 'up',
    desc: 'ผู้เล่นใหม่กี่ % ที่ยังกลับมาเล่นในวันที่ 7 บอกว่าเนื้อหากลางเกมดึงคนไว้ได้ไหม' },
  ForwardD30Retention: { name: 'กลับมาเล่นหลัง 30 วัน (D30)', unit: 'percent', better: 'up',
    desc: 'ผู้เล่นใหม่กี่ % ที่ยังเล่นอยู่หลัง 1 เดือน บอกว่าเนื้อหาระยะยาวพอไหม (ต้องรอ 30 วันถึงจะมีข้อมูล)' },

  // ---- money ----
  DailyRevenue: { name: 'รายได้ต่อวัน', unit: 'robux', better: 'up',
    desc: 'Robux ที่เกมได้รับในวันนั้น จาก Game Pass และ Developer Product' },
  ItemMonetizationRevenue: { name: 'Robux ที่ผู้เล่นใช้ (เกือบเรียลไทม์)', unit: 'robux', better: 'up',
    desc: 'Robux ที่ผู้เล่นจ่ายซื้อของในเกม อัปเดตเป็นรายชั่วโมง' },
  PayingUsers: { name: 'คนที่จ่ายเงินต่อวัน', unit: 'count', better: 'up',
    desc: 'จำนวนผู้เล่นที่ซื้อของด้วย Robux ในวันนั้น' },
  PayingUsersCVR: { name: '% ผู้เล่นที่จ่ายเงิน', unit: 'percent', better: 'up',
    desc: 'ในผู้เล่นทั้งหมดของวัน มีกี่ % ที่ซื้อของ บอกว่าของที่ขายน่าซื้อและหาเจอง่ายไหม' },
  AverageRevenuePerPayingUser: { name: 'รายได้ต่อคนที่จ่าย (ARPPU)', unit: 'robux', better: 'up',
    desc: 'คนที่ซื้อของ จ่ายเฉลี่ยคนละกี่ Robux ต่อวัน' },
  AverageRevenuePerUser: { name: 'รายได้ต่อผู้เล่น 1 คน (ARPDAU)', unit: 'robux', better: 'up',
    desc: 'รายได้ทั้งวันหารด้วยผู้เล่นทั้งหมด รวมคนที่ไม่จ่ายด้วย' },

  // ---- acquisition ----
  UniqueUsersWithImpressions: { name: 'คนที่เห็นเกมเรา', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่ไอคอนเกมเราไปโผล่ให้เห็น เช่น หน้าแรก ผลค้นหา' },
  UniqueUsersWithClicks: { name: 'คนที่กดเข้าหน้าเกม', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่กดไอคอนเข้ามาดูหน้ารายละเอียดเกม' },
  UniqueUsersWithPlaySessions: { name: 'คนที่กดเล่นจริง', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่เข้ามาเล่นเกม' },
  ImpressionCVR: { name: '% คนที่เห็นแล้วกดเข้า', unit: 'percent', better: 'up',
    desc: 'เห็นไอคอนแล้วกี่ % กดเข้ามา วัดว่าไอคอนกับชื่อเกมดึงดูดแค่ไหน' },
  ClickCVR: { name: '% คนที่เปิดหน้าเกมแล้วกดเล่น', unit: 'percent', better: 'up',
    desc: 'เข้ามาดูหน้าเกมแล้วกี่ % กดเล่น วัดว่ารูปปก คำอธิบาย และคะแนนไลก์ชวนเล่นแค่ไหน' },
  QualifiedEndToEndCVR: { name: '% คนที่เห็นแล้วเล่นจริงจัง', unit: 'percent', better: 'up',
    desc: 'จากคนที่เห็นเกม มีกี่ % ที่เข้ามาเล่นนานพอ (ไม่ใช่เข้าแล้วออกทันที)' },
  RFYPlayThroughRate: { name: '% คนจากหน้าแรกที่กดเล่น', unit: 'percent', better: 'up',
    desc: 'คนที่ Roblox แนะนำเกมเราให้บนหน้าแรก กดเล่นกี่ % ยิ่งสูง Roblox ยิ่งแนะนำเกมเราต่อ' },
  RFYD1Playtime: { name: 'เวลาเล่นวันแรกของคนจากหน้าแรก', unit: 'minutes', better: 'up',
    desc: 'คนที่มาจากหน้าแรก เล่นวันแรกเฉลี่ยกี่นาที' },
  RFYD2To7PlayDays: { name: 'วันที่กลับมาเล่น (วันที่ 2-7)', unit: 'days', better: 'up',
    desc: 'คนที่มาจากหน้าแรก กลับมาเล่นเฉลี่ยกี่วันในช่วงวันที่ 2-7' },
  ThumbnailImpressions: { name: 'จำนวนครั้งที่รูปปกถูกแสดง', unit: 'count', better: 'up',
    desc: 'รูปปกเกมถูกโชว์ให้คนเห็นกี่ครั้ง' },
  ThumbnailQualifiedPTR: { name: '% เห็นรูปปกแล้วเล่นจริงจัง', unit: 'percent', better: 'up',
    desc: 'เห็นรูปปกแล้วกี่ % เข้ามาเล่นนานพอ ใช้เทียบว่ารูปปกแบบไหนได้ผล' },
  SponsoredAdsImpressions: { name: 'โฆษณา: ครั้งที่แสดง', unit: 'count', better: 'up', desc: 'โฆษณา Sponsored Ads ถูกแสดงกี่ครั้ง' },
  SponsoredAdsClicks: { name: 'โฆษณา: ครั้งที่ถูกกด', unit: 'count', better: 'up', desc: 'โฆษณาถูกกดกี่ครั้ง' },
  SponsoredAdsSpendUsd: { name: 'โฆษณา: ค่าใช้จ่าย', unit: 'usd', better: 'down', desc: 'เงินที่จ่ายค่าโฆษณาในวันนั้น (ดอลลาร์)' },

  // ---- performance ----
  PeakConcurrentPlayers: { name: 'คนเล่นพร้อมกันสูงสุด', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่เล่นพร้อมกันมากที่สุดในช่วงเวลานั้น' },
  ClientCrashRate15m: { name: 'อัตราเกมเด้ง', unit: 'percent', better: 'down',
    desc: 'กี่ % ของการเล่นที่เกมเด้งหรือค้างจนปิด ยิ่งต่ำยิ่งดี' },
  ClientFpsAvg: { name: 'FPS ฝั่งผู้เล่น', unit: 'fps', better: 'up',
    desc: 'ความลื่นของภาพบนเครื่องผู้เล่น ต่ำกว่า 30 จะรู้สึกกระตุก', good: 50, bad: 30 },
  ServerFrameRateAvg: { name: 'ความลื่นของเซิร์ฟเวอร์', unit: 'fps', better: 'up',
    desc: 'เซิร์ฟเวอร์ประมวลผลได้กี่รอบต่อวินาที (เต็ม 60) ถ้าต่ำ ผู้เล่นจะรู้สึกแลค', good: 55, bad: 45 },
  OomUnexpectedExits: { name: 'เกมปิดเพราะแรมเต็ม', unit: 'count', better: 'down',
    desc: 'จำนวนครั้งที่เกมปิดเองเพราะเครื่องผู้เล่นหน่วยความจำไม่พอ ส่วนใหญ่เป็นมือถือ' },
  ClientMemoryUsagePercentageAvg: { name: 'แรมที่เกมใช้บนเครื่องผู้เล่น', unit: 'percent', better: 'down',
    desc: 'เกมใช้หน่วยความจำกี่ % ของเครื่องผู้เล่น' },
  ServerCrashCount: { name: 'เซิร์ฟเวอร์ล่ม', unit: 'count', better: 'down',
    desc: 'จำนวนครั้งที่เซิร์ฟเวอร์ของเกมล่ม ผู้เล่นทั้งห้องหลุดพร้อมกัน' },
  MatchmakingSignalsEstimatePingAvg: { name: 'ping เฉลี่ย', unit: 'ms', better: 'down',
    desc: 'ความหน่วงระหว่างผู้เล่นกับเซิร์ฟเวอร์ ยิ่งต่ำยิ่งดี เกิน 150 ms เริ่มรู้สึกช้า', good: 100, bad: 150 },

  // ---- safety ----
  TotalAbuseReports: { name: 'จำนวนการรีพอร์ต', unit: 'count', better: 'down',
    desc: 'จำนวนครั้งที่ผู้เล่นกดรีพอร์ตเนื้อหาหรือผู้เล่นอื่นในเกม' },
  UniqueAbuseReportSubmittersPer1000PlaytimeHours: { name: 'คนที่รีพอร์ตต่อ 1,000 ชั่วโมงเล่น', unit: 'count', better: 'down',
    desc: 'จำนวนคนที่กดรีพอร์ต ต่อเวลาเล่นรวม 1,000 ชั่วโมง ใช้เทียบได้แม้จำนวนผู้เล่นเปลี่ยน' },

  // ---- discord ----
  DiscordMembers: { name: 'สมาชิก Discord', unit: 'count', better: 'up',
    desc: 'จำนวนสมาชิกในเซิร์ฟเวอร์ Discord ณ สิ้นวัน (เริ่มเก็บตั้งแต่วันที่เชื่อม bot)' },
  DiscordOnlinePeak: { name: 'คนออนไลน์ใน Discord สูงสุด', unit: 'count', better: 'up',
    desc: 'จำนวนสมาชิกที่ออนไลน์พร้อมกันมากที่สุดของวัน (เช็กทุกชั่วโมง)' },
  DiscordActiveMembers: { name: 'คนที่พิมพ์ใน Discord ต่อวัน', unit: 'count', better: 'up',
    desc: 'จำนวนคนที่ส่งข้อความอย่างน้อย 1 ข้อความในวันนั้น ไม่นับ bot บอกว่าคอมมิวนิตี้คึกคักแค่ไหน' },
  DiscordMessages: { name: 'ข้อความต่อวัน', unit: 'count', better: 'up',
    desc: 'จำนวนข้อความที่คนพิมพ์ในทุกห้องที่ bot มองเห็น รวมโพสต์ในห้องฟอรัม ไม่นับข้อความจาก bot' },
  DiscordJoins: { name: 'สมาชิกใหม่ต่อวัน', unit: 'count', better: 'up',
    desc: 'คนที่เข้าเซิร์ฟเวอร์วันนั้นและยังอยู่ถึงตอนนี้ (คนที่เข้าแล้วออกไปแล้วจะไม่ถูกนับ)' },
};

// How to read a benchmark percentile (Roblox compares us with similar games).
export const PERCENTILE_BANDS = [
  { min: 75, status: 'good', text: 'ดีมาก' },
  { min: 50, status: 'good', text: 'ดี' },
  { min: 25, status: 'warning', text: 'ต่ำกว่าค่ากลาง' },
  { min: 0, status: 'critical', text: 'ต้องแก้' },
];

export const SECTIONS = [
  {
    id: 'overview', title: 'ภาพรวม',
    intro: 'ตัวเลขหลักของเกมในหน้าเดียว และสัญญาณที่ควรสนใจตอนนี้',
    kpis: ['DailyActiveUsers', 'ForwardD1Retention', 'AveragePlayTimeMinutesPerDAU', 'DailyRevenue', 'PayingUsersCVR', 'ClientCrashRate15m'],
  },
  {
    id: 'players', title: 'ผู้เล่นและการกลับมาเล่น',
    intro: 'มีคนเล่นเท่าไหร่ ผู้เล่นใหม่กับผู้เล่นเก่า และกลับมาเล่นซ้ำไหม',
    kpis: ['DailyActiveUsers', 'MonthlyActiveUsers', 'ForwardD1Retention', 'ForwardD7Retention', 'AveragePlayTimeMinutesPerDAU', 'AverageSessionLengthMinutes', 'DauMauStickiness'],
    charts: [
      { type: 'stack', breakdown: 'newVsReturning', title: 'ผู้เล่นต่อวัน: ใหม่ กับ กลับมาเล่น' },
      { type: 'line', metrics: ['ForwardD1Retention', 'ForwardD7Retention'], title: 'อัตรากลับมาเล่น', benchmark: 'ForwardD1Retention' },
      { type: 'line', metrics: ['AveragePlayTimeMinutesPerDAU', 'AverageSessionLengthMinutes'], title: 'เวลาเล่น (นาที)' },
      { type: 'bars', breakdown: 'byPlatform', title: 'ผู้เล่นแยกตามอุปกรณ์ (7 วันล่าสุด)' },
      { type: 'bars', breakdown: 'byCountry', title: 'ผู้เล่นแยกตามประเทศ (7 วันล่าสุด)' },
      { type: 'bars', breakdown: 'byAge', title: 'ผู้เล่นแยกตามอายุ (7 วันล่าสุด)' },
      { type: 'bars', breakdown: 'd1ByPlatform', title: 'กลับมาเล่นวันถัดไป (D1) แยกตามอุปกรณ์', unit: 'percent' },
    ],
  },
  {
    id: 'revenue', title: 'รายได้',
    intro: 'ได้เงินเท่าไหร่ จากอะไร และคนจ่ายกี่ %',
    kpis: ['DailyRevenue', 'PayingUsers', 'PayingUsersCVR', 'AverageRevenuePerPayingUser', 'AverageRevenuePerUser'],
    charts: [
      { type: 'line', metrics: ['DailyRevenue'], title: 'รายได้ต่อวัน (Robux)' },
      { type: 'line', metrics: ['PayingUsers'], title: 'คนที่จ่ายเงินต่อวัน' },
      { type: 'bars', breakdown: 'topProducts', title: 'สินค้าขายดี (Robux)', unit: 'robux' },
      { type: 'bars', breakdown: 'revBySource', title: 'รายได้แยกตามประเภท (Robux)', unit: 'robux' },
    ],
  },
  {
    id: 'acquisition', title: 'คนมาจากไหน',
    intro: 'คนเจอเกมเราจากไหน และจากเห็นเกมไปจนถึงกดเล่น หายไปตรงไหน',
    kpis: ['UniqueUsersWithImpressions', 'ImpressionCVR', 'ClickCVR', 'QualifiedEndToEndCVR', 'RFYPlayThroughRate'],
    charts: [
      { type: 'steps', metrics: ['UniqueUsersWithImpressions', 'UniqueUsersWithClicks', 'UniqueUsersWithPlaySessions'], title: 'จากเห็นเกม ถึงกดเล่น (รวมช่วงที่เลือก)' },
      { type: 'bars', breakdown: 'bySource', title: 'ผู้เล่นมาจากช่องทางไหน' },
      { type: 'line', metrics: ['UniqueUsersWithImpressions'], title: 'คนที่เห็นเกมเราต่อวัน' },
      { type: 'line', metrics: ['ImpressionCVR', 'ClickCVR'], title: 'อัตราการกดเข้า และกดเล่น' },
    ],
  },
  {
    id: 'performance', title: 'ประสิทธิภาพเกม',
    intro: 'เกมลื่นไหม เด้งบ่อยไหม (Roblox เก็บข้อมูลส่วนนี้ย้อนหลังแค่ 28 วัน)',
    kpis: ['ClientCrashRate15m', 'ClientFpsAvg', 'ServerFrameRateAvg', 'OomUnexpectedExits', 'MatchmakingSignalsEstimatePingAvg', 'PeakConcurrentPlayers'],
    charts: [
      { type: 'line', metrics: ['ClientCrashRate15m'], title: 'อัตราเกมเด้ง' },
      { type: 'line', metrics: ['ClientFpsAvg', 'ServerFrameRateAvg'], title: 'ความลื่น (FPS)' },
      { type: 'line', metrics: ['OomUnexpectedExits'], title: 'เกมปิดเพราะแรมเต็ม (ครั้งต่อวัน)' },
      { type: 'line', metrics: ['PeakConcurrentPlayers'], title: 'คนเล่นพร้อมกันสูงสุดต่อวัน' },
    ],
  },
  {
    id: 'funnels', title: 'Tutorial และ Funnel',
    intro: 'ผู้เล่นผ่านแต่ละขั้นกี่คน และหลุดที่ขั้นไหนมากที่สุด (30 วันล่าสุด)',
  },
  {
    id: 'safety', title: 'ความปลอดภัย',
    intro: 'ผู้เล่นรีพอร์ตบ่อยแค่ไหน',
    kpis: ['TotalAbuseReports', 'UniqueAbuseReportSubmittersPer1000PlaytimeHours'],
    charts: [
      { type: 'line', metrics: ['TotalAbuseReports'], title: 'จำนวนการรีพอร์ตต่อวัน' },
    ],
  },
  { id: 'discord', title: 'Discord', intro: 'คอมมิวนิตี้ Discord คึกคักแค่ไหน คนเข้าใหม่กี่คน และคุยกันห้องไหนมากที่สุด (ตัวเลขสดอัปเดตทุก 5–10 นาที กราฟรายวันอัปเดตทุกชั่วโมง)',
    kpis: ['DiscordMembers', 'DiscordOnlinePeak', 'DiscordActiveMembers', 'DiscordMessages', 'DiscordJoins'],
    charts: [
      { type: 'line', metrics: ['DiscordActiveMembers'], title: 'คนที่พิมพ์ใน Discord ต่อวัน' },
      { type: 'line', metrics: ['DiscordMessages'], title: 'ข้อความต่อวัน' },
      { type: 'line', metrics: ['DiscordJoins'], title: 'สมาชิกใหม่ต่อวัน' },
      { type: 'line', metrics: ['DiscordMembers'], title: 'จำนวนสมาชิก (สิ้นวัน)' },
      { type: 'bars', breakdown: 'discordChannels24h', title: 'ห้องที่คนคุยกันมากที่สุด (ข้อความ 24 ชั่วโมงล่าสุด)' },
      { type: 'bars', breakdown: 'discordChannels', title: 'ห้องที่คนคุยกันมากที่สุด (ข้อความ 7 วันล่าสุด)' },
      { type: 'bars', breakdown: 'discordForumPosts', title: 'โพสต์ใหม่ในห้องฟอรัม (30 วันล่าสุด)' } ] },
];

// Thai names for breakdown values the API returns.
export const LABELS = {
  Computer: 'คอมพิวเตอร์', Phone: 'มือถือ', Tablet: 'แท็บเล็ต', Console: 'เครื่องเกมคอนโซล', Web: 'เว็บ', TV: 'ทีวี', VR: 'VR',
  New: 'ผู้เล่นใหม่', Returning: 'กลับมาเล่น',
  AgeUnder9: 'ต่ำกว่า 9 ปี', Age9AndOverToUnder13: '9-12 ปี', Age13AndOverToUnder16: '13-15 ปี',
  Age16AndOverToUnder18: '16-17 ปี', Age18AndOverToUnder21: '18-20 ปี', Age21OrOver: '21 ปีขึ้นไป', AgeUnchecked: 'ไม่ได้ยืนยันอายุ',
  HomeRecommendation: 'หน้าแรก (Roblox แนะนำ)', ContinueToPlay: 'เล่นต่อจากครั้งก่อน', Others: 'อื่นๆ', Search: 'ค้นหา',
  Friends: 'เพื่อนชวน', Charts: 'ชาร์ตจัดอันดับ', Curation: 'Roblox คัดเลือก', SponsoredAds: 'โฆษณา Sponsored', SearchAds: 'โฆษณาในผลค้นหา',
  DevProduct: 'Developer Product (ของใช้แล้วหมด)', GamePass: 'Game Pass', CommissionAvatar: 'ค่าคอมมิชชันไอเท็มอวาตาร์',
  TH: 'ไทย', US: 'สหรัฐฯ', BR: 'บราซิล', JP: 'ญี่ปุ่น', PH: 'ฟิลิปปินส์', VN: 'เวียดนาม', ID: 'อินโดนีเซีย', FR: 'ฝรั่งเศส',
  DE: 'เยอรมนี', GB: 'สหราชอาณาจักร', MY: 'มาเลเซีย', KR: 'เกาหลีใต้', MX: 'เม็กซิโก', CA: 'แคนาดา', AU: 'ออสเตรเลีย',
  ES: 'สเปน', IT: 'อิตาลี', RU: 'รัสเซีย', TR: 'ตุรกี', SA: 'ซาอุดีอาระเบีย', IN: 'อินเดีย', SG: 'สิงคโปร์', TW: 'ไต้หวัน', CN: 'จีน',
};
// Breakdown values to leave out of charts (API placeholders).
export const HIDE_VALUES = ['RAQI_RESERVED_DIMENSION_VALUES_UNKNOWN', '?'];

// Funnel names (as sent by the game's AnalyticsService code) -> Thai title and what it tracks.
export const FUNNELS = {
  FUNNEL_TYPE_ONBOARDING: { title: 'ผู้เล่นใหม่: จากเข้าเกมถึงผ่านด่านแรก', desc: 'เส้นทางหลักของผู้เล่นใหม่ ขั้นไหนหลุดเยอะคือจุดที่ควรแก้ก่อน' },
  Tutorial: { title: 'Tutorial แบบเต็ม', desc: 'ขั้นตอนสอนเล่นแบบเต็ม' },
  TutorialQuickGuide: { title: 'Tutorial แบบย่อ', desc: 'ขั้นตอนสอนเล่นแบบสั้น' },
  TutorialSkip: { title: 'ข้าม Tutorial', desc: 'มีคนกดข้าม Tutorial กี่คน' },
  LobbyLaunch: { title: 'จาก Lobby เข้าเกม', desc: 'ขั้นตอน teleport จาก Lobby เข้าไปในเกม ถ้าหลุดตรงนี้แปลว่าระบบมีปัญหา' },
  Match: { title: 'การเล่น 1 แมตช์', desc: 'เริ่มแมตช์ จบแมตช์ และเล่นต่อ' },
  TempestSurvivorsWaves: { title: 'โหมด Tempest Survivors', desc: 'ผู้เล่นไปถึงเวฟที่เท่าไหร่' },
  InfinityWaves: { title: 'โหมด Infinity Waves', desc: 'ผู้เล่นไปถึงเวฟที่เท่าไหร่' },
  CaveAct1CombatGuide: { title: 'ถ้ำ Act 1: สอนต่อสู้', desc: 'ด่านสอนต่อสู้ในถ้ำ' },
  CaveHarvestGuide: { title: 'ถ้ำ: สอนเก็บแร่', desc: 'ด่านสอนเก็บทรัพยากร' },
};
// Order funnels appear in (others follow, sorted by users).
export const FUNNEL_ORDER = ['FUNNEL_TYPE_ONBOARDING', 'Tutorial', 'TutorialQuickGuide', 'TutorialSkip', 'LobbyLaunch', 'Match', 'TempestSurvivorsWaves', 'InfinityWaves', 'CaveAct1CombatGuide', 'CaveHarvestGuide'];
