// Plain constants (no "use client"), so both server and client components can import them.

/** Applied to text that disappears (but stays readable to screen readers) in the collapsed desktop sidebar. */
export const HIDE_WHEN_COLLAPSED = "lg:in-data-[sidebar=collapsed]:sr-only";

export const SIDEBAR_STORAGE_KEY = "sheetpilot:sidebar";
export const SIDEBAR_ATTRIBUTE = "data-sidebar";

/** Runs before paint (inline in the layout): copies the saved collapse choice onto <html>, so there is no flash. */
export const SIDEBAR_INIT_SCRIPT = `try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="collapsed")document.documentElement.setAttribute("${SIDEBAR_ATTRIBUTE}","collapsed")}catch(e){}`;
