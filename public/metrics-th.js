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
  { id: 'roster', title: 'ผู้เล่นรายคน', extra: true,
    intro: 'ดูผู้เล่นทีละคน: ใครเก่ง ใครรวย ใครตัวเลขผิดปกติ และค้นหาผู้เล่นเพื่อเปิดดูข้อมูลเซฟทั้งหมด (อ่านจากข้อมูลเซฟของเกมโดยตรง ไม่ใช่ตัวเลขจาก Roblox)' },
  { id: 'economy', title: 'เศรษฐกิจในเกม', extra: true,
    intro: 'เงินในเกม (เหรียญ เพชร ฯลฯ) ไหลเข้าไหลออกแค่ไหน ถ้าเงินเข้ามากกว่าออกมากๆ ของจะเฟ้อ ผู้เล่นรวยเร็วเกินไป' },
  { id: 'explore', title: 'สำรวจข้อมูล', extra: true,
    intro: 'เลือกตัวเลขที่อยากดู แล้วเลือกว่าจะแยกดูตามอะไร เช่น ประเทศ อุปกรณ์ หรือประเภทผู้เล่น (ข้อมูลอัปเดตวันละครั้ง)' },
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

// ---------- extra metrics (explore tab) ----------
// [Thai name, unit, better ('up'|'down'|null), one-line meaning]
const X = (name, unit, better, desc) => ({ name, unit, better, desc });
export const EXTRA_METRICS = {
  DailyCohortRetention: X('กลับมาเล่นรายวันตามรุ่น', 'percent', 'up', 'ผู้เล่นที่เริ่มเล่นในวันเดียวกัน (รุ่น) กลับมาเล่นอีกกี่ % ในแต่ละวันถัดมา'),
  WeeklyCohortRetention: X('กลับมาเล่นรายสัปดาห์ตามรุ่น', 'percent', 'up', 'ผู้เล่นที่เริ่มเล่นในสัปดาห์เดียวกันกลับมาเล่นอีกกี่ % ในแต่ละสัปดาห์ถัดมา'),
  TotalSessionsEndedInBucket: X('จำนวนรอบเล่นแยกตามความยาว', 'count', null, 'นับรอบการเล่นที่จบลง แยกตามว่าเล่นนานแค่ไหน'),
  EndToEndCVR: X('% คนที่เห็นแล้วกดเล่น', 'percent', 'up', 'จากคนที่เห็นเกม มีกี่ % ที่เข้ามาเล่นจริง'),
  QualifiedUniqueUsersWithPlaySessions: X('คนที่เล่นนานพอ (นับเป็นการเล่นจริง)', 'count', 'up', 'คนที่เข้ามาแล้วอยู่นานพอ ไม่ใช่เข้าแล้วออกทันที'),
  RFYDuration0To60: X('% ออกภายใน 1 นาทีแรก', 'percent', 'down', 'คนที่มาจากหน้าแรกแล้วออกภายใน 60 วินาที ยิ่งต่ำยิ่งดี'),
  RFYDuration61To180: X('% ออกภายใน 1-3 นาที', 'percent', 'down', 'คนที่มาจากหน้าแรกแล้วออกระหว่างนาทีที่ 1-3 ยิ่งต่ำยิ่งดี'),
  RFYD8To28PlayDays: X('วันที่กลับมาเล่น (วันที่ 8-28)', 'days', 'up', 'คนที่มาจากหน้าแรกกลับมาเล่นเฉลี่ยกี่วันในช่วงวันที่ 8-28'),
  RFYD2To7Playtime: X('เวลาเล่นวันที่ 2-7 ของคนจากหน้าแรก', 'minutes', 'up', 'เวลาเล่นเฉลี่ยต่อคนในวันที่ 2-7'),
  RFYD8To28Playtime: X('เวลาเล่นวันที่ 8-28 ของคนจากหน้าแรก', 'minutes', 'up', 'เวลาเล่นเฉลี่ยต่อคนในวันที่ 8-28'),
  RFYD1CoplayDays: X('วันที่เล่นกับเพื่อน (วันแรก)', 'days', 'up', 'วันที่คนจากหน้าแรกเล่นกับเพื่อนโดยตั้งใจในวันแรก'),
  RFYD2To7CoplayDays: X('วันที่เล่นกับเพื่อน (วันที่ 2-7)', 'days', 'up', 'วันที่เล่นกับเพื่อนโดยตั้งใจในวันที่ 2-7'),
  RFYD8To28CoplayDays: X('วันที่เล่นกับเพื่อน (วันที่ 8-28)', 'days', 'up', 'วันที่เล่นกับเพื่อนโดยตั้งใจในวันที่ 8-28'),
  RFYD1QualifiedPlaySessions: X('รอบเล่นจริงจังต่อคน (วันแรก)', 'count', 'up', 'จำนวนรอบเล่นที่นานพอ ต่อคนในวันแรก'),
  RFYD2To7QualifiedPlaySessions: X('รอบเล่นจริงจังต่อคน (วันที่ 2-7)', 'count', 'up', 'จำนวนรอบเล่นที่นานพอ ต่อคนในวันที่ 2-7'),
  RFYD8To28QualifiedPlaySessions: X('รอบเล่นจริงจังต่อคน (วันที่ 8-28)', 'count', 'up', 'จำนวนรอบเล่นที่นานพอ ต่อคนในวันที่ 8-28'),
  RFYD1SpendDay: X('วันที่จ่ายเงินต่อคน (วันแรก)', 'days', 'up', 'วันที่คนจากหน้าแรกซื้อของในวันแรก'),
  RFYD2To7SpendDays: X('วันที่จ่ายเงินต่อคน (วันที่ 2-7)', 'days', 'up', 'วันที่ซื้อของในวันที่ 2-7'),
  RFYD8To28SpendDays: X('วันที่จ่ายเงินต่อคน (วันที่ 8-28)', 'days', 'up', 'วันที่ซื้อของในวันที่ 8-28'),
  RFYD1RobuxSpend: X('Robux ที่จ่ายต่อคน (วันแรก)', 'robux', 'up', 'Robux ที่คนจากหน้าแรกจ่ายเฉลี่ยในวันแรก'),
  RFYD2To7RobuxSpend: X('Robux ที่จ่ายต่อคน (วันที่ 2-7)', 'robux', 'up', 'Robux ที่จ่ายเฉลี่ยในวันที่ 2-7'),
  RFYD8To28RobuxSpend: X('Robux ที่จ่ายต่อคน (วันที่ 8-28)', 'robux', 'up', 'Robux ที่จ่ายเฉลี่ยในวันที่ 8-28'),
  ClientCpuTimeAvg: X('เวลา CPU ฝั่งผู้เล่น', 'ms', 'down', 'เครื่องผู้เล่นใช้เวลาประมวลผลต่อเฟรมเท่าไหร่ ยิ่งต่ำยิ่งลื่น'),
  ClientCrashCount: X('จำนวนครั้งที่เกมเด้งฝั่งผู้เล่น', 'count', 'down', 'จำนวนครั้งที่เกมเด้งบนเครื่องผู้เล่น ยิ่งน้อยยิ่งดี'),
  ClientMemoryUsageAvg: X('แรมที่เกมใช้ฝั่งผู้เล่น (เฉลี่ย)', 'count', 'down', 'หน่วยความจำที่เกมใช้บนเครื่องผู้เล่น ยิ่งต่ำยิ่งปลอดภัย'),
  CpuCoreUtilization: X('การใช้ CPU ของเซิร์ฟเวอร์', 'percent', 'down', 'เซิร์ฟเวอร์ใช้ CPU กี่ % ถ้าใกล้เต็มจะแลค'),
  RotraceTotalCalls: X('การเรียกระบบในนาทีแรกหลังเข้าเกม', 'count', null, 'ตัวเลขเทคนิค ใช้ดูว่าช่วงเข้าเกมหนักแค่ไหน'),
  CpuTimeAvg: X('เวลา CPU ของเซิร์ฟเวอร์', 'ms', 'down', 'เซิร์ฟเวอร์ใช้เวลาประมวลผลต่อเฟรมเท่าไหร่ ยิ่งต่ำยิ่งดี'),
  MemoryUsageAvg: X('แรมที่เซิร์ฟเวอร์ใช้', 'count', 'down', 'หน่วยความจำของเซิร์ฟเวอร์ ถ้าเต็มเซิร์ฟเวอร์จะล่ม'),
  SessionDurationSecondsAvg: X('ความยาวรอบเล่นเฉลี่ย', 'seconds', 'up', 'เข้าเกม 1 ครั้งอยู่เฉลี่ยกี่วินาที'),
  EconomyAverageWalletBalance: X('เงินในกระเป๋าเฉลี่ยต่อคน', 'count', null, 'ผู้เล่นถือเงินในเกมเฉลี่ยเท่าไหร่ (ตัวเลขเฉลี่ยถูกดึงขึ้นโดยบัญชีที่รวยมาก)'),
  EconomyTransactionAmount: X('ปริมาณเงินที่หมุนเวียน', 'count', null, 'จำนวนเงินในเกมที่ได้รับหรือใช้ไป'),
  EconomyTransactionCount: X('จำนวนครั้งที่ทำธุรกรรม', 'count', null, 'จำนวนครั้งที่ผู้เล่นได้รับหรือใช้เงินในเกม'),
  FunnelCohortCompletionRate: X('% ผ่านขั้นตอนของรุ่น', 'percent', 'up', 'ผู้เล่นรุ่นเดียวกันทำขั้นตอนนี้สำเร็จกี่ %'),
  FunnelCohortSessionCompletionRate: X('% ผ่านขั้นตอนของรุ่น (นับเป็นรอบเล่น)', 'percent', 'up', 'รอบเล่นของรุ่นเดียวกันที่ทำขั้นตอนนี้สำเร็จกี่ %'),
  FunnelStepChurnRate: X('% หลุดที่ขั้นนี้ (รอบเล่น)', 'percent', 'down', 'รอบเล่นที่หลุดออกที่ขั้นนี้ ยิ่งต่ำยิ่งดี'),
  FunnelStepCompletionRate: X('% ผ่านขั้นนี้ (รอบเล่น)', 'percent', 'up', 'รอบเล่นที่ผ่านขั้นนี้ไปได้'),
  FunnelStepOverallCompletionRate: X('% ผ่านถึงขั้นนี้จากขั้นแรก (รอบเล่น)', 'percent', 'up', 'ของรอบเล่นที่เริ่ม มีกี่ % มาถึงขั้นนี้'),
  FunnelStepTotalCount: X('จำนวนรอบเล่นที่ถึงขั้นนี้', 'count', null, 'จำนวนรอบเล่นที่มาถึงขั้นนี้'),
  FunnelUserChurnRate: X('% คนที่หลุดที่ขั้นนี้', 'percent', 'down', 'ผู้เล่นที่หลุดออกที่ขั้นนี้ ยิ่งต่ำยิ่งดี'),
  FunnelUserOverallCompletionRate: X('% คนที่ผ่านถึงขั้นนี้จากขั้นแรก', 'percent', 'up', 'ของผู้เล่นที่เริ่ม มีกี่ % มาถึงขั้นนี้'),
  FunnelUserStepCompletionRate: X('% คนที่ผ่านขั้นนี้', 'percent', 'up', 'ผู้เล่นที่ผ่านขั้นนี้ไปได้'),
  FunnelUserTotalCount: X('จำนวนคนที่ถึงขั้นนี้', 'count', null, 'จำนวนผู้เล่นที่มาถึงขั้นนี้'),
  JourneyTotalUsers: X('คนที่เริ่มเส้นทาง', 'count', null, 'ผู้เล่นที่เข้าเส้นทางนี้'),
  JourneyCompletionUsers: X('คนที่ไปถึงปลายทาง', 'count', 'up', 'ผู้เล่นที่ไปถึงขั้นสุดท้ายของเส้นทาง'),
  JourneyStageUserCount: X('คนในแต่ละช่วงของเส้นทาง', 'count', null, 'จำนวนผู้เล่นที่ไปถึงแต่ละช่วง'),
  JourneyNodeUserCount: X('คนในแต่ละจุดของเส้นทาง', 'count', null, 'จำนวนผู้เล่นที่ผ่านแต่ละจุด'),
  CustomEventAvgPerUserValue: X('เหตุการณ์พิเศษที่เกมส่งมา (เฉลี่ยต่อคน)', 'count', null, 'ค่าเฉลี่ยของเหตุการณ์ที่เกมบันทึกเองต่อผู้เล่น 1 คน'),
  ThumbnailAverageSessionLengthMinutes: X('เวลาเล่นต่อรอบ แยกตามรูปปก', 'minutes', 'up', 'คนที่มาจากรูปปกแต่ละแบบ เล่นต่อรอบนานแค่ไหน'),
  ThumbnailL7QualifiedPTR: X('% เล่นจริงจังใน 7 วัน แยกตามรูปปก', 'percent', 'up', 'เห็นรูปปกแล้วเล่นจริงจังภายใน 7 วันกี่ %'),
  ThumbnailQualifiedPlays: X('จำนวนการเล่นจริงจัง แยกตามรูปปก', 'count', 'up', 'การเล่นที่นานพอ จากรูปปกแต่ละแบบ'),
  ThumbnailWinningSegments: X('รูปปกที่ชนะการทดสอบ', 'count', null, 'จำนวนกลุ่มผู้เล่นที่รูปปกนี้ชนะ'),
  DataStoreConsumedReadRequests: X('โควตาอ่านเซฟที่ใช้ไป', 'count', 'down', 'จำนวนครั้งที่เกมอ่านข้อมูลเซฟ ถ้าใกล้เต็มโควตา เซฟจะช้า'),
  DataStoreConsumedWriteRequests: X('โควตาเขียนเซฟที่ใช้ไป', 'count', 'down', 'จำนวนครั้งที่เกมบันทึกข้อมูลเซฟ'),
  DataStoreConsumedListRequests: X('โควตาไล่รายการเซฟที่ใช้ไป', 'count', 'down', 'จำนวนครั้งที่เกมไล่ดูรายการเซฟ'),
  DataStoreConsumedRemoveRequests: X('โควตาลบเซฟที่ใช้ไป', 'count', 'down', 'จำนวนครั้งที่เกมลบข้อมูลเซฟ'),
  DataStoreReadRequests: X('การอ่านเซฟ', 'count', null, 'จำนวนคำขออ่านข้อมูลเซฟ'),
  DataStoreWriteRequests: X('การบันทึกเซฟ', 'count', null, 'จำนวนคำขอบันทึกข้อมูลเซฟ'),
  DataStoreRequests: X('คำขอเซฟทั้งหมด', 'count', null, 'จำนวนคำขอเซฟทั้งหมด'),
  DataStoreRequestsByStatus: X('คำขอเซฟแยกตามผลลัพธ์', 'count', null, 'จำนวนคำขอเซฟที่สำเร็จหรือล้มเหลว'),
  DataStoreStorageUsageBytes: X('พื้นที่เซฟที่ใช้', 'bytes', null, 'ข้อมูลเซฟของผู้เล่นทั้งหมดใหญ่แค่ไหน'),
  MemoryStoreMemoryUsageBytes: X('พื้นที่ Memory Store ที่ใช้', 'bytes', null, 'หน่วยความจำชั่วคราวที่เกมใช้'),
  MemoryStoreRequests: X('คำขอ Memory Store', 'count', null, 'จำนวนคำขอ Memory Store'),
  AdsPublisherReportingTotalImpressions: X('โฆษณาในเกม: จำนวนครั้งที่แสดง', 'count', 'up', 'โฆษณาที่แสดงในเกมเราถูกแสดงกี่ครั้ง'),
  AdsPublisherReportingTotalRevenueRobux: X('โฆษณาในเกม: รายได้', 'robux', 'up', 'Robux ที่ได้จากการแสดงโฆษณาในเกม'),
  AdsPublisherReportingVideo2DImpressions: X('วิดีโอโฆษณาแลกรางวัล: ครั้งที่แสดง', 'count', 'up', 'ผู้เล่นดูวิดีโอโฆษณาเพื่อรับรางวัลกี่ครั้ง'),
  AdsPublisherReportingVideo2DRevenueRobux: X('วิดีโอโฆษณาแลกรางวัล: รายได้', 'robux', 'up', 'Robux ที่ได้จากวิดีโอโฆษณาแลกรางวัล'),
  AdsPublisherReportingVideo2DDailyUniqueViewer: X('วิดีโอโฆษณาแลกรางวัล: คนที่ดู', 'count', 'up', 'ผู้เล่นที่ดูวิดีโอโฆษณาแลกรางวัลต่อวัน'),
};

const GUESS_PERCENT = /(CVR|Retention|Rate|Stickiness|Ratio|Percentage|PTR)$|CompletionRate|ChurnRate|SkipRate|PctOf/;
// Name, unit and meaning for any metric key: Thai text when we have it, otherwise a guess from the English name.
export function metricInfo(key) {
  if (METRICS[key]) return METRICS[key];
  if (EXTRA_METRICS[key]) return EXTRA_METRICS[key];
  let unit = 'count';
  if (GUESS_PERCENT.test(key)) unit = 'percent';
  else if (/Robux/.test(key) || (/Revenue/.test(key) && !/Per/.test(key))) unit = 'robux';
  else if (/Usd/.test(key)) unit = 'usd';
  else if (/Minutes/.test(key)) unit = 'minutes';
  else if (/Hours/.test(key)) unit = 'hours';
  else if (/Seconds/.test(key)) unit = 'seconds';
  else if (/Bytes/.test(key)) unit = 'bytes';
  return { name: key.replace(/([a-z0-9])([A-Z])/g, '$1 $2'), unit, better: null, desc: 'ยังไม่มีคำอธิบายภาษาไทยสำหรับตัวเลขนี้ (ชื่อเป็นภาษาอังกฤษจาก Roblox)', guessed: true };
}

// Thai names for "break down by ..." choices in the explore tab.
export const DIM_TH = {
  none: 'รวมทุกคน (ไม่แยก)', '': 'รวมทุกคน (ไม่แยก)', Total: 'รวมทุกคน (ไม่แยก)',
  AcquisitionSource: 'ช่องทางที่คนเจอเกม', FirstPlayAcquisitionSource: 'ช่องทางที่เจอเกมครั้งแรก', AgeGroupV2: 'กลุ่มอายุ', AgeGroup: 'กลุ่มอายุ',
  Country: 'ประเทศ', Gender: 'เพศ', Locale: 'ภาษา', OperatingSystem: 'ระบบปฏิบัติการ', Platform: 'อุปกรณ์',
  UserO18Eligibility: 'อายุเกิน 18 หรือไม่', UserSegmentationAccountAge: 'อายุบัญชี Roblox',
  UserSegmentationActivationStatus: 'สถานะการเล่นของผู้เล่น', UserSegmentationEngagementLevel: 'ระดับการเล่นจริงจัง',
  UserSegmentationPayerStatus: 'เคยจ่ายเงินหรือไม่', UserSegmentationPlatformActivationStatus: 'สถานะการเล่นบน Roblox',
  UserSegmentationPlatformSpenderStatus: 'เคยจ่ายเงินบน Roblox หรือไม่',
  CohortDay: 'รุ่น (รายวัน)', CohortWeek: 'รุ่น (รายสัปดาห์)', IsNewUser: 'ผู้เล่นใหม่/เก่า', SessionTimeBucket: 'ความยาวรอบเล่น',
  BalanceType: 'ชนิดเงิน', RevenueSource: 'แหล่งรายได้', ProductKey: 'สินค้า', ProductType: 'ประเภทสินค้า', SalesLocation: 'จุดขาย',
  CurrencyType: 'ชนิดเงินในเกม', ItemSku: 'ไอเท็ม', TransactionType: 'ประเภทธุรกรรม', FlowType: 'เงินเข้า/เงินออก', PayerStatus: 'คนจ่ายเงิน/ไม่จ่าย',
  FunnelName: 'ชื่อ Funnel', FunnelStep: 'ขั้นของ Funnel', JourneyName: 'ชื่อเส้นทาง', CustomEventName: 'ชื่อเหตุการณ์', Place: 'แมพ', PlaceVersion: 'เวอร์ชันแมพ',
  CrashType: 'ชนิดการเด้ง', AbuseCategory: 'ประเภทการรีพอร์ต', AbuseChannel: 'ช่องทางรีพอร์ต', ThumbnailAsset: 'รูปปก', MemoryGroup: 'กลุ่มแรม',
  CustomField1: 'ช่องข้อมูลที่เกมกำหนด 1', CustomField2: 'ช่องข้อมูลที่เกมกำหนด 2', CustomField3: 'ช่องข้อมูลที่เกมกำหนด 3',
  AdFormat: 'รูปแบบโฆษณา', AdPlacementId: 'ตำแหน่งโฆษณา', DataStoreOperation: 'ชนิดคำขอเซฟ', DataStoreStatus: 'ผลคำขอเซฟ', DataStoreTypeV2: 'ชนิดเซฟ',
};
