/**
 * Triggers a browser file download for a Blob with automatic Object URL cleanup.
 * Safe no-op during SSR.
 */
export function downloadBlob(blob: Blob, filename = "document", revokeDelayMs = 15_000): void {
    if (
        typeof window === "undefined" ||
        typeof document === "undefined" ||
        typeof URL === "undefined" ||
        typeof URL.createObjectURL !== "function"
    ) {
        return;
    }
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
    }, revokeDelayMs);
}

/**
 * Opens a binary document (PDF, image, etc.) in a new browser tab via Blob URL,
 * automatically falling back to `downloadBlob` if the browser blocks popups.
 */
export function openBlobDocument(blob: Blob, filename = "document", revokeDelayMs = 60_000): void {
    if (
        typeof window === "undefined" ||
        typeof URL === "undefined" ||
        typeof URL.createObjectURL !== "function"
    ) {
        return;
    }
    const objectUrl = URL.createObjectURL(blob);
    const popup = window.open(objectUrl, "_blank", "noopener,noreferrer");
    if (!popup && typeof document !== "undefined") {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
    }
    setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
    }, revokeDelayMs);
}
