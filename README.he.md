<div dir="rtl">

<h1 align="center">תמונת מצב · AI Street Situation</h1>

<p align="center">
  <b>מה קורה עכשיו בכל רחוב?</b><br>
  כותבים כתובת ומקבלים מזג אוויר, תנועה, חניה, מצלמות ציבוריות ותמונות רחוב,<br>
  עם סיכום AI קצר. קוד פתוח, רץ על השרת שלכם, ולא צריך מפתח API כדי להתחיל.
</p>

<p align="center">
  <a href="https://buymeacoffee.com/yossipardo"><img alt="קנו לי בירה" src="docs/images/buy-me-a-beer.svg" height="44"></a>
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="#התחלה-מהירה">התחלה מהירה</a> ·
  <a href="docs/deploy.md">העלאה לשרת</a> ·
  <a href="docs/sources.md">מקורות מידע</a> ·
  <a href="CONTRIBUTING.md">תרומה לפרויקט</a>
</p>

![דף הבית: מזג אוויר, מצלמות ותמונות באזור שלך](docs/screenshots/home-he.webp)

## מה מקבלים

**תכנון נסיעה.** המסלול, שעת ההגעה, מזג האוויר לשעה שבה תגיעו לכל נקודה, מקומות לעצור בהם וחניה ביעד. אפשר לצאת עכשיו או לבחור שעה עד שבוע קדימה.

![תכנון נסיעה מירושלים לתל אביב](docs/screenshots/trip-he.webp)

**חיפוש חניה.** חניונים על המפה עם מחיר, גודל ושעות פתיחה, וניווט בלחיצה אחת ב-Waze או ב-Google Maps.

![חיפוש חניה](docs/screenshots/parking-he.webp)

**לראות את הדרך לפני שיוצאים.** מצלמות ציבוריות חיות לאורך המסלול, לפי סדר המעבר לידן. בדוגמה: הלסינקי לטמפרה.

![מצלמות לאורך המסלול](docs/screenshots/route-cameras.webp)

**סיכום קצר ב-AI.** מה חשוב, מאיפה הגיע כל נתון ומה חסר. עובד עם מודל מקומי (Ollama) או עם Anthropic. _בתמונה הזו נתוני דוגמה; כל שאר התמונות אמיתיות._

![סיכום AI](docs/screenshots/ai-summary-he.webp)

ועוד:

- **עברית ואנגלית**, כולל תצוגה מימין לשמאל. מבין כתובות כמו שכותבים אותן: `רח' הרצל 10 ת"א`.
- **נתונים כנים.** לכל נתון מוצגים המקור והגיל שלו. מה שחסר מופיע ברשימה, ולא מנוחש.
- **פרטיות.** בלי חשבונות, בלי מעקב ובלי analytics. המיקום מעוגל לכ-1 ק״מ, ורק אם אישרתם.
- **כבוד לבעלי המצלמות.** תמונה מוצגת רק כשתנאי השימוש מתירים, וה-AI לא מזהה אנשים או לוחיות רישוי.

## התחלה מהירה

צריך [Node.js](https://nodejs.org) בגרסה 20.9 ומעלה.

</div>

```bash
git clone https://github.com/yossi123654/AI-street-situation.git
cd AI-street-situation
npm install
npm run dev
```

<div dir="rtl">

פותחים את <http://localhost:3000>, וזהו. מעדיפים Docker? <code>docker compose up --build</code>.

### להפעיל עוד

מעתיקים את `.env.example` ל-`.env.local` ומגדירים מה שרוצים. הכול אופציונלי.

| יכולת                   | הגדרה                                                              |
| ----------------------- | ------------------------------------------------------------------ |
| תנועה ואירועים בזמן אמת | `TOMTOM_API_KEY` או `HERE_API_KEY`                                 |
| AI מקומי וחינמי         | `OLLAMA_URL=http://localhost:11434` ואז `ollama pull qwen2.5vl:7b` |
| AI בשירות מנוהל         | `ANTHROPIC_API_KEY`                                                |
| מצלמות תנועה בלונדון    | `TFL_APP_KEY` (חינם)                                               |
| חיפוש כתובות של Google  | `GEOCODING_PROVIDER=google` ו-`GOOGLE_MAPS_API_KEY`                |

### להעלות לאוויר

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yossi123654/AI-street-situation)

לשירותים החינמיים שמאחורי האפליקציה (Nominatim, ‏Open-Meteo, ‏OSRM ואחרים) יש כללי שימוש שחייבים לעמוד בהם. קראו את [מדריך ההעלאה](docs/deploy.md) לפני שאתם משתפים קישור ציבורי.

## תרומה לפרויקט

הכי עוזר עכשיו: **מצלמות ציבוריות בישראל** עם תנאי שימוש ברורים, **ספקי נתונים** חדשים ו**תרגומים**. מתחילים ב-[CONTRIBUTING.md](CONTRIBUTING.md). יש גם [מכתב מוכן](docs/camera-permission-request.md) לבקשת אישור ממפעילי מצלמות.

הפרויקט עזר לכם? אפשר [לקנות לי בירה](https://buymeacoffee.com/yossipardo) 🍺

## רישיון

[MIT](LICENSE). נתונים ממקורות חיצוניים כפופים לרישיון שלהם, כפי שמוצג באפליקציה. נתוני OpenStreetMap שבתיקייה `data/osm` הם תחת [ODbL](data/osm/README.md).

</div>
