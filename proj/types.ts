
export interface ProductDataItem {
  Name: string;
  Description: string;
  Current_Price: string;
  Original_Price: string;
  Price_Prefix: string;
  Price_Main_Display: string;
  Price_Suffix: string;
  Sales_Story: string;
  Disclaimer: string;
  Brand: string;
  Category: string;
  Name_French?: string;
  Description_French?: string;
  Disclaimer_French?: string;
  Current_Price_French?: string;
  Original_Price_French?: string;
  Price_Prefix_French?: string;
  Price_Main_Display_French?: string;
  Price_Suffix_French?: string;
  Sales_Story_French?: string;
  Brand_French?: string;
  Category_French?: string;
  /** Page of the source document the product was extracted from (added client-side). */
  Source_Page?: number;
}

export type PageStatus = 'pending' | 'running' | 'done' | 'error' | 'cancelled';

/** Result of extracting ONE page of the document. */
export interface PageResult {
  page: number;
  status: PageStatus;
  items: ProductDataItem[];
  error?: string;
  /** Number of characters found in the page's embedded text layer (PDF only). */
  textChars?: number;
  /** True when the page's text content was sent to the AI together with the page image. */
  usedText?: boolean;
}

export type ExportFormat = 'csv' | 'xlsx' | 'json' | 'tsv';
