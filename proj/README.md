<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/dc1e2823-5625-4e9d-abd1-89c2cd535752

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`


## What's new

- **Text content of each page**: for PDFs, the text embedded in every page (banners, price callouts, product names,
  disclaimers) is read with pdf.js, rebuilt as positioned lines and sent to the AI together with the page image.
  Values are copied from the text instead of guessed from pixels. Toggle: "Use text content of each page".
  Pages without a text layer (scans / outlined text) automatically fall back to image-only.
- **Page-by-page extraction**: pages are processed one at a time, results appear as each page finishes, a failed page
  doesn't stop the others, rate limits are retried automatically, and you can Cancel or Retry single/failed pages.
  A `Page` column shows where each product came from.
- **File type selection**: download or copy the result as CSV, Excel (.xlsx), JSON or TSV.

## Matches the approved sample sheet (Data_Extraction_Sample.csv)

- Column names/order match the sheet. Marché exports the 22-column bilingual layout (Name French ... Category French, incl. `OriginalPriceFrench`).
- `retailerExamples.ts` holds the sheet's own rows per retailer group; they are sent to the AI as reference rows.
- Price formats: Current Price with `$`, Original Price number only, French prices as `4,99 $`.
