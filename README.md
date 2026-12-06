# setaroom

setaroom is a bilingual bedroom planner for rearranging the furniture you already own. Enter room and furniture dimensions, mark doors, windows and fixed furniture, then compare layouts and download a floor plan. You can also align a floor plan with a room photo or use the optional image service to preview changes.

setaroom ابزار فارسی و انگلیسی برای چیدمان اتاق‌خواب با وسایل موجود است. ابعاد اتاق و وسایل را وارد کنید، چیدمان‌ها را مقایسه کنید و پلان دلخواه را دانلود کنید. برای ساخت پلان به عکس نیاز ندارید.

Built with OpenAI Codex.

The included room images are AI-generated examples.

## Run locally

With Node.js 22.9 or later, run `npm start` in the project directory. Open [the English planner](http://127.0.0.1:4317/) or [the Persian planner](http://127.0.0.1:4317/fa/).

Floor plans work without an API key. To enable the local server's optional photo previews, copy `.env.example` to `.env` and set `OPENAI_API_KEY`. The local image server sends photos used for those previews to the OpenAI API.

## Run tests

Install Python's Playwright package with `python -m pip install playwright` and make sure Google Chrome is installed. Run `npm test` for the Worker and browser tests.
