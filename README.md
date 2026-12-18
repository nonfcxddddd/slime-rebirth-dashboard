# Slime Rebirth Analytics Dashboard

แดชบอร์ดข้อมูลหลังบ้านของเกม **[UPD 1.25 & x2] Slime Rebirth** ดึงข้อมูลจาก Roblox Analytics API (Open Cloud)
แสดงผลเป็นภาษาไทย แบ่งหมวด: ภาพรวม / ผู้เล่นและการกลับมาเล่น / รายได้ / คนมาจากไหน / ประสิทธิภาพเกม / Tutorial และ Funnel / ความปลอดภัย

## ทำงานยังไง

- **GitHub Actions** (`.github/workflows/update.yml`) ทำงานทุก 5–10 นาที (GitHub อาจเริ่มรอบช้าไปบ้าง): ตัวเลข Discord และจำนวนคนที่เล่นอยู่ตอนนี้อัปเดตทุกรอบ ส่วนข้อมูลวิเคราะห์จาก Roblox ดึงใหม่ทุกชั่วโมง → สร้างหน้าเว็บ → เผยแพร่บน GitHub Pages
- **ข้อมูลถูกเข้ารหัสทั้งหมด** (AES-256-GCM, รหัสผ่านผ่าน PBKDF2) repo นี้เป็นสาธารณะ แต่คนอื่นเห็นแค่ตัวอักษรที่อ่านไม่ออก ต้องใส่รหัสผ่านในหน้าเว็บก่อนถึงจะเห็นข้อมูล
- **ประวัติเก็บเป็น text** ใน `history/YYYY-MM.tsv.enc` (เดือนละไฟล์) ข้างในเป็นบรรทัด `ประเภท<TAB>เวลา<TAB>ชื่อ<TAB>ค่า` บีบอัดด้วย gzip แล้วเข้ารหัส อัปเดตวันละ 3 ครั้ง ใช้พื้นที่ประมาณไม่กี่ MB ต่อปี
  - `d` ตัวเลขรายวัน, `b` ตัวเลขรายวันแยกตามประเภท (อุปกรณ์ ประเทศ อายุ สินค้า แหล่งที่มา), `f` funnel รายวัน, `s` อันดับเทียบเกมที่คล้ายกัน, `i` ข้อมูลราย 30 นาที/รายชั่วโมง, `l` ชื่อที่แสดง

## Secrets ที่ต้องตั้ง (Settings → Secrets and variables → Actions)

| ชื่อ | คืออะไร |
| --- | --- |
| `ROBLOX_API_KEY` | API key ของ Roblox (universe-analytics: read เฉพาะเกมนี้) |
| `DASHBOARD_PASSWORD` | รหัสผ่านสำหรับเปิดดูแดชบอร์ด ใช้รหัสยาวอย่างน้อย 12 ตัวอักษร |
| `DISCORD_BOT_TOKEN` | (ไม่บังคับ) token ของ Discord bot สำหรับหมวด Discord |

ถ้าเปลี่ยน `DASHBOARD_PASSWORD` (เช่น ลืมรหัส) ไฟล์ประวัติเก่าจะเปิดด้วยรหัสใหม่ไม่ได้ ให้ลบโฟลเดอร์ `history/` ใน repo แล้วกด Run workflow ระบบจะดึงข้อมูลใหม่ทั้งหมดด้วยรหัสใหม่ (ประมาณ 10 นาที) สิ่งที่หายมีแค่ข้อมูลที่ดึงย้อนหลังไม่ได้ เช่น จำนวนคนออนไลน์ใน Discord รายชั่วโมง

## เชื่อม Discord

bot อ่านข้อมูลอย่างเดียว ไม่โพสต์และไม่แก้อะไรในเซิร์ฟเวอร์ และเก็บแค่ตัวเลขสถิติ ไม่เก็บเนื้อหาข้อความหรือรายชื่อคน

1. ไปที่ https://discord.com/developers/applications แล้วกด **New Application** ตั้งชื่อ เช่น "Slime Stats"
2. แท็บ **Bot**: เปิด **Server Members Intent** (ใช้นับคนเข้าใหม่) แล้วกด Save ส่วน Message Content Intent ยังไม่ต้องเปิด เพราะตอนนี้นับแค่จำนวน ไม่ได้อ่านเนื้อหาข้อความ
3. แท็บ **General Information**: คัดลอก **Application ID**
4. เชิญ bot เข้าเซิร์ฟเวอร์ด้วยลิงก์นี้ (เปลี่ยน `APP_ID` เป็นเลขข้อ 3) สิทธิ์ที่ขอมีแค่ View Channels และ Read Message History
   `https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot&permissions=66560`
5. แท็บ **Bot** กด **Reset Token** แล้วคัดลอก token (ห้ามส่งให้ใคร ห้ามวางในแชต)
6. ตั้ง token ให้ GitHub: `gh secret set DISCORD_BOT_TOKEN --repo nonfcxddddd/slime-rebirth-dashboard` แล้ววาง token
7. ถ้าจะดูบนเครื่องด้วย ให้เพิ่มบรรทัด `DISCORD_BOT_TOKEN=...` ในไฟล์ `.env`

ห้องส่วนตัวที่ bot มองไม่เห็นจะไม่ถูกนับ ถ้า bot อยู่หลายเซิร์ฟเวอร์ ให้ตั้ง variable `DISCORD_GUILD_ID` (Settings → Secrets and variables → Actions → Variables)

## รันบนเครื่องตัวเอง (ข้อมูลแบบนาทีต่อนาที)

1. ใส่ key ในไฟล์ `.env` (`ROBLOX_API_KEY=...`) ไฟล์นี้ไม่ถูกอัปโหลดขึ้น GitHub
2. `node server.mjs` แล้วเปิด http://localhost:5177

ต้องใช้ Node 22 ขึ้นไป ไม่ต้องติดตั้ง package เพิ่ม

## ไฟล์

| ไฟล์ | หน้าที่ |
| --- | --- |
| `src/roblox.mjs` | เรียก Roblox API |
| `src/collect.mjs` | รวบรวมข้อมูลที่หน้าเว็บใช้ |
| `src/discord.mjs` | นับสถิติ Discord (สมาชิก ออนไลน์ ข้อความ คนเข้าใหม่) |
| `src/store.mjs` | อ่าน/เขียนประวัติ text ที่เข้ารหัส |
| `src/crypto.mjs`, `public/crypto.js` | เข้ารหัส/ถอดรหัส (ฝั่ง server / ฝั่งเบราว์เซอร์) |
| `src/build-site.mjs` | สิ่งที่ GitHub Actions รัน |
| `server.mjs` | เซิร์ฟเวอร์สำหรับรันบนเครื่อง |
| `public/` | หน้าเว็บ (`metrics-th.js` = คำอธิบายภาษาไทยของทุกตัวเลข) |
