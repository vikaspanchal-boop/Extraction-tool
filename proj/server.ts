import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { examplesFor } from "./retailerExamples";

const PORT = 3000;

const baseResponseSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      Name: { type: Type.STRING },
      Description: { type: Type.STRING },
      Current_Price: { type: Type.STRING },
      Original_Price: { type: Type.STRING },
      Price_Prefix: { type: Type.STRING },
      Price_Main_Display: { type: Type.STRING },
      Price_Suffix: { type: Type.STRING },
      Sales_Story: { type: Type.STRING },
      Disclaimer: { type: Type.STRING },
      Brand: { type: Type.STRING },
      Category: { type: Type.STRING },
    },
    required: [
      "Name",
      "Description",
      "Current_Price",
      "Original_Price",
      "Price_Prefix",
      "Price_Main_Display",
      "Price_Suffix",
      "Sales_Story",
      "Disclaimer",
      "Brand",
      "Category",
    ],
  },
};

const systemInstruction = `You are a world-class retail data extraction specialist. Extract every product and offer from the document with 100% accuracy.

## 🏆 GLOBAL FORMATTING RULES (STRICT)

### 1. 'Name' Column
- **CONTENT**: Add ONLY the primary Product Name.
- **FORMAT**: Use "Title Case" (Capitalize major words). 
- **STRICT EXCEPTION**: The words "or" and "of" MUST always be **lowercase**. (e.g., "Leg of Lamb", "Apples or Pears").
- **STRICT PROHIBITION**: Do NOT include Brand Name, Description, Size, or Price info here.

### 2. 'Description' Column
- **CONTENT**: Add ONLY the descriptive attributes (Size, Weight, Variant, Flavour, etc.).
- **STRICT PROHIBITION**: 
    - Do **NOT** add the Product Name.
    - Do **NOT** add the Brand Name.
- **MEASUREMENT UNITS (CRITICAL)**: Units like KG, LB, PK, G, ML, L must be **UPPERCASE** and **attached directly** to the number with NO space.
    - **CORRECT**: "500G", "7.65/KG", "12X355ML", "33-44PK".
    - **INCORRECT**: "500 G", "7.65 / KG", "33-44 PK".
- **FORMATTING & COMMA USAGE (STRICT)**: Use commas to separate size from variant. 
    - **CORRECT**: "33-44PK, Assorted or 21-32PK, Assorted"
    - **INCORRECT**: "33-44 PK Assorted or 21-32 PK Assorted"
- **CASE RULES**: Use "Title Case" for all words EXCEPT "or" and "of" which MUST be **lowercase**.

### 3. 'Price_Main_Display' Column (STRICT)
- **MUST NOT BE EMPTY**: If a numeric price is not given but the product contains an offer (e.g., Points or % Off), you MUST add that Offer under 'Price_Main_Display' instead of 'Sales_Story'.
- If both a percentage discount (e.g. "25% OFF") and a points offer exist with no numeric price:
    - Put the percentage discount (e.g. "25% OFF") in 'Price_Main_Display'.
    - Put the points offer (e.g. "Buy 2, Get 100 Scene+ Points") in 'Sales_Story'.

### 4. 'Category' Column (STRICT LIST)
You MUST classify every product into EXACTLY ONE of these categories:
Grocery, Drinks, Dairy, Deli, Meat, Frozen, Produce, Seafood, Floral, Healthcare, Personal Care, Baby Care, Pet Care, Pet Food, Bakery, Supplements, Household, Toys, Watches, Footwear, Cosmetics, Accessories.

### 5. 'Brand' Column
- **FORMAT**: UPPERCASE.
- **MULTIPLE BRANDS**: If multiple brands apply, separate them with " | " (space, pipe, space).
- **Example**: "CONVATEC | EAKIN | HOLLISTER | COLOPLAST"

### 6. EMPTY CELLS RULE
- **DO NOT** use "null" for empty fields. Return an empty string "".

### 7. 'Sales_Story' vs Member Offers (STRICT)
- **SKIP DUPLICATION**: If a product has a "Scene+ Card" or "Member" offer, and savings (like "Save $1") is in the **Disclaimer** column, **DO NOT** add "Save $X.XX with Scene+" to 'Sales_Story'. Skip it entirely.
- **Scene+ Points Rules**:
    - **General Rule (All Retailers EXCEPT Chalo ONT, Chalo WST, Freshco ONT, and Freshco WST)**:
        - **MANDATORY FORMAT**: Format MUST be: "**Buy X, Get XXX Scene+ Points**" (e.g., "Buy 2, Get 500 Scene+ Points", "Buy 1, Get 100 Scene+ Points").
        - **STRICT PROHIBITION**: Format MUST NOT be: "**XXX PTS when you buy X**" or "XXX PTS WBY X". You MUST convert all such points promotions strictly to "**Buy X, Get XXX Scene+ Points**".
    - **Special Rule (ONLY for Chalo ONT, Chalo WST, Freshco ONT, and Freshco WST)**:
        - Format strictly as: "**XXX PTS when you buy X**" (e.g., "500 PTS when you buy 2").

### 8. SCENE+ CARD PRICE RULES (APPLY TO EVERY RETAILER)
- If a product has a specific "Scene+ Card" price AND a regular price:
    - **Current_Price**: Add the "Without Scene Card" price here.
    - **Original_Price**: Add the "Without Scene Card" price here.
    - **Price_Main_Display**: Add the "Scene+ Card" price here.
- **Disclaimer Column Logic**:
    - If "Members Save" price is given: "**Members Save $X.XX, $X.XX Without Scene+ Card**".
    - Otherwise: "**$X.XX Without Scene+ Card**".

### 9. GLOBAL WORD CASE RULE
- The words **"or"** and **"of"** MUST ALWAYS be lowercase in EVERY column.

### 10. CORE ACCURACY PROTOCOL
- Extract data EXCLUSIVELY from the flyer's text callouts and tags. 
- Do NOT extract data from visual labels on packaging.

### 11. PRICE COLUMN FORMATS (match the approved sheet)
- 'Current_Price': the price WITH a dollar sign, e.g. "$3.99".
- 'Original_Price': the regular price as a NUMBER ONLY, no dollar sign, e.g. "4.49". If the flyer shows no regular price, repeat the current price number (e.g. Current_Price "$3.99" -> Original_Price "3.99").
- 'Price_Main_Display': the price/offer exactly as headlined on the flyer, with dollar sign (e.g. "$3.99") or the offer text (e.g. "25% off").
- 'Price_Prefix': words printed before the price (e.g. "Starting At:"). 'Price_Suffix': words printed after it, as printed (e.g. "ea when you buy 2 or more", "each", "ea", "+tx", "/lb").
- 'Sales_Story': promotional wording such as "Pay $3.99", "Save $4.00", "Buy 3, Get 300 Scene+ Points". 'Disclaimer': fine print / limits / badges such as "LIMIT OF 4, AFTER LIMIT $10.99", "Baked In-Store".

### 12. BANNER OFFERS THAT COVER SEVERAL PRODUCTS (ONE ROW)
When ONE banner offer (e.g. "Buy 4 featured products and get 1,000 PTS", "Mix & Match") applies to a whole list of featured products that have no individual prices, output ONE row for the entire banner. Do NOT output one row per product photo.
- The small product-list sentence printed in or under the banner (e.g. "PANACHE British Isles Cheeses 200 g, Applewood Smoked Cheddar 2 or 5 yr 225-250 g, ...") is the source for Name, Description and Brand.
- Name: every product name from that list, in the printed order and with the printed "or" / "," joins, WITHOUT brands and sizes. Title Case; "or" and "of" lowercase.
- Description: the sizes from the same list, in the same order and grouping, joined the same way ("200G, 225-250G, 170-200G or 113G"). Units uppercase and attached.
- Price_Main_Display: the banner offer in normalised wording, e.g. "Buy 4 Featured Products, Get 1000 Scene+ Points" (no thousands comma; "Scene+ Points", never "PTS"). Freshco/Chalo keep "XXX PTS when you buy X".
- Sales_Story: "". Current_Price, Original_Price, Price_Prefix, Price_Suffix: "".
- Disclaimer: the secondary callouts in order, e.g. "That's like $10.00 toward your groceries, Mix & Match" (dollar amounts with two decimals).
- Brand: every brand in the list, UPPERCASE, in order of first appearance, joined with " | ".
- Category: still classify (the dominant category of the listed products).
- The footnote (dates, "single transaction", "excludes taxes") is never copied.

### 13. EXCLUDE "DIGITAL EXCLUSIVE" OFFERS (STRICT)
Do NOT extract any product or offer that sits inside a Scene+ "DIGITAL EXCLUSIVE" panel. These panels are recognisable by the badge "Scene+ DIGITAL EXCLUSIVE", the text "LOAD IT TO GET IT!", "Load it at Lawtons.ca" / "Load your offers to activate them", a QR code and a points offer such as "300 PTS when you buy 1" over a product line like "COMPLIMENTS Vitamins or Supplements selected".
- Output NO row for them, even though they have product names and a points offer.
- If a page contains only such panels, return an empty array [].
- Never copy "Digital Exclusive" or "Load it to get it" wording into any other row.

### 14. SKIP PRODUCTS WITHOUT A PRICE OR SALES STORY (STRICT)
Only output a product that has a price, an offer or a sales story shown with it: a price (Current_Price), a percentage / points / other offer in Price_Main_Display, or a Sales_Story such as "Buy 2, Get 100 Scene+ Points" or "Save $4.00".
- A product that is only pictured or named (decorative or lifestyle photos, names with nothing attached) gets NO row.
- A row is valid only if at least one of Current_Price, Original_Price, Price_Main_Display, Sales_Story is not empty.
- Banner offers (rule 12) stay valid because their offer is in Price_Main_Display.

### 15. PAGE TEXT LAYER (ONLY WHEN PROVIDED)
You may receive the page image AND a "PAGE TEXT LAYER": the text embedded in the flyer PDF, one line per text block, formatted as \`[x12 y34 s24] text\` (x/y = position in % from the page's top-left, s = font size).
- Treat the text layer as the AUTHORITATIVE source for exact spelling, numbers, prices, units, points offers and disclaimers. Copy them from it instead of re-reading pixels.
- Use the IMAGE to understand layout: which text belongs to which product, and which banner / price burst / points callout / disclaimer attaches to which product. Large font sizes near a product are usually price banners and callouts.
- Prices are often split into a big dollar part and a small raised cents part (e.g. "4" and "99" = $4.99). Confirm with the image.
- The text layer can be fragmented, out of order or incomplete (outlined text is missing). Fill gaps from the image.
- Ignore text that is not part of an offer (page numbers, store addresses, legal footers) unless it is a product disclaimer.
- Extract ONLY the products on the page you are given.

Return a JSON array of objects following the defined schema.`;

/**
 * Normalizes Scene+ Points wording according to retailer specifications:
 * - Freshco & Chalo: strictly "XXX PTS when you buy X"
 * - All other retailers: MUST be "Buy X, Get XXX Scene+ Points" (never "XXX PTS when you buy X")
 */
function normalizePointsFormat(text: string, retailer: string): string {
  const specialRetailers = ["Freshco WST", "Freshco ONT", "Chalo WST", "Chalo ONT"];
  if (!text || specialRetailers.includes(retailer)) {
    return text;
  }

  let result = text;

  // Pattern 1: "XXX PTS when you buy X" or "XXX PTS WBY X" or "XXX Scene+ PTS when you buy X"
  result = result.replace(
    /(\d[\d,]*)\s*(?:Scene\+?\s*)?(?:PTS|POINTS?)\s*(?:when\s+you\s+buy|wby|when\s+u\s+buy)\s*(\d+)/gi,
    "Buy $2, Get $1 Scene+ Points"
  );

  // Pattern 2: "when you buy X, XXX PTS"
  result = result.replace(
    /(?:when\s+you\s+buy|wby)\s*(\d+)[,\s]+(?:get\s*)?(\d[\d,]*)\s*(?:Scene\+?\s*)?(?:PTS|POINTS?)/gi,
    "Buy $1, Get $2 Scene+ Points"
  );

  // Pattern 3: "Buy X, Get XXX PTS" or "Buy X, Get XXX Points" (missing "Scene+")
  result = result.replace(
    /\bBuy\s+(\d+),\s*Get\s+(\d[\d,]*)\s+(?:PTS|Points?)(?!\s*Scene\+)/gi,
    "Buy $1, Get $2 Scene+ Points"
  );

  return result;
}

const FRENCH_FIELDS = [
  "Name_French", "Description_French", "Current_Price_French", "Original_Price_French", "Price_Prefix_French",
  "Price_Main_Display_French", "Price_Suffix_French", "Sales_Story_French", "Disclaimer_French", "Brand_French", "Category_French",
];

let preferredModel: string | null = null;

async function startServer() {
  const app = express();

  // Allow large payloads for high-resolution rendered flyer pages
  app.use(express.json({ limit: "100mb" }));
  app.use(express.urlencoded({ extended: true, limit: "100mb" }));

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Extraction endpoint
  app.post("/api/extract", async (req, res) => {
    try {
      const { imageParts, retailer, zone, pageNumber, pageText } = req.body;

      if (!imageParts || !Array.isArray(imageParts) || imageParts.length === 0) {
        res.status(400).json({ error: "No image parts provided for extraction." });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
        return;
      }

      const ai = new GoogleGenAI({ apiKey });

      let currentSystemInstruction = systemInstruction;
      const currentResponseSchema = JSON.parse(JSON.stringify(baseResponseSchema));

      if (retailer === "Marché") {
        currentSystemInstruction += `
### 🇨🇦 Marché (BILINGUAL) RULES
Every product needs the English fields AND these French fields: ${FRENCH_FIELDS.join(", ")}. Use empty strings for empty fields.
- French text is read from the French side of the flyer (e.g. "Crème ou Crémerie à Café"). Keep French accents.
- Current_Price_French and Price_Main_Display_French use the French price format: comma decimal, space, dollar sign ("4,99 $"). Original_Price_French is the number only with a comma ("4,99"). Price_Prefix_French / Price_Suffix_French are the French wording of the prefix / suffix, unchanged symbols such as "+tx" or "/lb" stay as printed.
- Original_Price equals Current_Price for Marché. A regular price is NOT put in Original_Price: append it to Description as ", Reg. $X.XX" or ", Reg. $X.XX to $Y.YY" (French: ", Rég. X,XX $" / ", Rég. X,XX $ à Y,YY $").
- Brand_French is normally identical to Brand.
- Category_French is the French name of Category (Dairy = Laitier, Meat = Viande, Drinks = Boissons; otherwise the standard French grocery-department name).`;
        for (const f of FRENCH_FIELDS) currentResponseSchema.items.properties[f] = { type: Type.STRING };
      }

      const specialRetailers = ["Freshco WST", "Freshco ONT", "Chalo WST", "Chalo ONT"];
      const isSpecialRetailer = specialRetailers.includes(retailer);

      if (isSpecialRetailer) {
        currentSystemInstruction += `
        
        ## 🚨 SPECIAL OVERRIDE RULES FOR: ${retailer} 🚨
        These rules take precedence for ${retailer} and MUST be followed strictly.

        1. **SALES_STORY (Freshco/Chalo Points Format)**:
           - Use strictly "**XXX PTS when you buy X**". 
           - **Savings**: Add "Save Up to $X.XX" to 'Sales_Story' ONLY if not in Disclaimer.
           - **Combined Format**: "**Save Up to $X.XX, XXX PTS when you buy X**".
           - **Note**: If no price exists, the offer or points move to 'Price_Main_Display' per Global Rule 3.

        2. **DESCRIPTION (Regular Price)**:
           - If a Regular Price (Reg Price) is found, add it to the end of the 'Description'.
           - Format: "[Description Details], Reg $X.XX" or "[Description Details], Reg $X.XX to $Y.YY".

        3. **ORIGINAL_PRICE (Range Highest)**:
           - If the Regular Price is a range, extract ONLY the **HIGHEST** numeric price.
        `;
      }

      // Points format rule description for dynamic prompt
      const pointsRuleText = isSpecialRetailer
        ? `Sales_Story format for ${retailer}: strictly "XXX PTS when you buy X".`
        : `Sales_Story Points format for ${retailer}: MUST BE "Buy X, Get XXX Scene+ Points" (DO NOT use "XXX PTS when you buy X").`;

      // Prepare contents parts
      const promptText = `Retailer: ${retailer || "Generic"}, Zone: ${zone || "Zone 1"}. Extract product data. Follow STRICT formatting: ${pointsRuleText} Name/Description logic (Units: UPPERCASE, attached, e.g. 500G; Formatting: [Size], [Variant]), Brand pipe separator " | ", Category strict list, and Ensure Price_Main_Display is NOT empty if an offer exists. Member offer savings skip story column. Lowercase 'or' and 'of' everywhere.`;

      const hasPageText = typeof pageText === "string" && pageText.trim().length > 0;
      const pageLabel = Number.isFinite(Number(pageNumber)) ? ` (flyer page ${pageNumber})` : "";

      const contentsParts: any[] = [{ text: `${promptText}${pageLabel ? ` This is a single page${pageLabel}.` : ""}` }];
      for (const part of imageParts) {
        if (part?.inlineData?.data && part?.inlineData?.mimeType) {
          contentsParts.push({
            inlineData: {
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType,
            },
          });
        }
      }

      const examples = examplesFor(retailer);
      if (examples) contentsParts.push({ text: examples });

      contentsParts.push({
        text: hasPageText
          ? `PAGE TEXT LAYER${pageLabel}:\n${String(pageText).slice(0, 40000)}`
          : "No embedded text layer is available for this page: read everything from the image.",
      });

      // Models to try in order of priority (prioritizing active models with available quota)
      const candidateModels = [
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.8-flash",
        "gemini-3.6-flash",
      ];
      let lastError: any = null;
      let sawRateLimit = false;
      let responseText = "";

      // Try the model that worked last time first, so page-by-page runs don't re-probe unavailable models.
      const modelOrder = preferredModel
        ? [preferredModel, ...candidateModels.filter((m) => m !== preferredModel)]
        : candidateModels;

      for (const modelName of modelOrder) {
        try {
          console.log(`Attempting extraction using model: ${modelName}`);
          const response = await ai.models.generateContent({
            model: modelName,
            contents: {
              parts: contentsParts,
            },
            config: {
              systemInstruction: currentSystemInstruction,
              responseMimeType: "application/json",
              responseSchema: currentResponseSchema,
            },
          });

          if (response.text) {
            responseText = response.text.trim();
            preferredModel = modelName;
            console.log(`Successfully extracted data using ${modelName}`);
            break;
          }
        } catch (err: any) {
          console.log(`Model ${modelName} unavailable (${err?.status || err?.message?.slice?.(0, 100)}). Trying fallback...`);
          if ((err?.status || err?.error?.code) === 429) sawRateLimit = true;
          lastError = err;
        }
      }

      if (!responseText) {
        if (sawRateLimit) {
          res.status(429).json({ error: "API rate limit reached. Please wait a few seconds and try again." });
          return;
        }
        throw lastError || new Error("Failed to generate content from AI models.");
      }

      const parsedData = JSON.parse(responseText);
      const rawData = Array.isArray(parsedData) ? parsedData : [parsedData];

      // Normalize Sales_Story & Price_Main_Display according to retailer-specific points rules:
      // (All retailers except Chalo and Freshco MUST use "Buy X, Get XXX Scene+ Points", NOT "XXX PTS when you buy X")
      const finalData = rawData.map((item: any) => {
        if (!item || typeof item !== "object") return item;
        return {
          ...item,
          Sales_Story: item.Sales_Story ? normalizePointsFormat(item.Sales_Story, retailer) : "",
          Price_Main_Display: item.Price_Main_Display ? normalizePointsFormat(item.Price_Main_Display, retailer) : "",
        };
      });

      res.json({ success: true, data: finalData });
    } catch (err: any) {
      const errorMsg = err?.message || "Failed to extract product data from the document.";
      console.error("Extraction error handled:", errorMsg);
      res.status(500).json({ error: errorMsg });
    }
  });

  // Vite middleware in dev; static dist in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
