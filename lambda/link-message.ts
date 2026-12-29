// Returns the code if the text is a LINK message, otherwise nothing
export const linkCodeFrom = (text = '') =>
    text.trim().toUpperCase().match(/^LINK ([A-HJ-NP-Z2-9]{8})$/)?.[1];
