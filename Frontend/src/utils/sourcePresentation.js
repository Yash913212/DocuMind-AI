export function getSourcePresentation(source = {}) {
  const documentName = String(source.document || "Unknown source").trim();
  const isExternalReference = /^web:/i.test(documentName) || source.chunk_type === "web";
  const pageNumber = Number(source.page_number);
  const hasPositivePage = Number.isInteger(pageNumber) && pageNumber > 0;
  const kind = isExternalReference ? "reference" : "document";
  const canPreviewPage = kind === "document" && hasPositivePage && /\.pdf$/i.test(documentName);
  const locationLabel = isExternalReference
    ? "External reference"
    : hasPositivePage
      ? `Page ${pageNumber}`
      : source.source_anchor || source.page || "Source location unavailable";

  return {
    kind,
    canPreviewPage,
    locationLabel,
    actionLabel: canPreviewPage
      ? `Inspect Page ${pageNumber} in ${documentName}`
      : `Inspect evidence from ${documentName}`,
  };
}
