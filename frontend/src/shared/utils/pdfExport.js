export const KHMER_MONTHS = [
  'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
  'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ',
];

export const ENGLISH_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const ENGLISH_SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const formatDateKhmer = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '';
  return `${d.getDate()} ${KHMER_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const sanitizePdfFilename = (name, fallback = 'export') => {
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_');
  return cleaned || fallback;
};

const stripExportExtension = (name) =>
  String(name || 'schedule').replace(/\.(pdf|png|jpe?g)$/i, '') || 'schedule';

const renderElementToCanvas = async (el, scale = 2) => {
  const { default: html2canvas } = await import('html2canvas');
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  return html2canvas(el, {
    scale,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    scrollX: 0,
    scrollY: 0,
    imageTimeout: 15000,
  });
};

const triggerBlobDownload = (blobOrDataUrl, filename) => {
  const link = document.createElement('a');
  let objectUrl = '';
  if (blobOrDataUrl instanceof Blob) {
    objectUrl = URL.createObjectURL(blobOrDataUrl);
    link.href = objectUrl;
  } else {
    link.href = blobOrDataUrl;
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
};

/**
 * Render an ordered list of DOM elements (1 element per PNG file) into crisp image download(s).
 */
export const exportElementsToImages = async ({
  elements,
  filename,
  scale = 2,
}) => {
  const pageElements = Array.from(elements || []);
  if (pageElements.length === 0) return false;

  const baseName = stripExportExtension(filename);

  for (let i = 0; i < pageElements.length; i++) {
    const canvas = await renderElementToCanvas(pageElements[i], scale);
    const outName =
      pageElements.length === 1 ? `${baseName}.png` : `${baseName}_Page${i + 1}.png`;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    triggerBlobDownload(blob || canvas.toDataURL('image/png'), outName);
    if (i < pageElements.length - 1) {
      await new Promise((r) => setTimeout(r, 180));
    }
  }

  return true;
};

/**
 * Render an ordered list of DOM elements (1 element per PDF page) into an A4 PDF download.
 * Supports Portrait ('p') or Landscape ('l') and maps [data-pdf-link] anchors as clickable links.
 */
export const exportElementsToPdf = async ({
  elements,
  filename,
  orientation = 'p',
  scale = 2,
}) => {
  const pageElements = Array.from(elements || []);
  if (pageElements.length === 0) return false;

  const { default: jsPDF } = await import('jspdf');

  const pdf = new jsPDF(orientation, 'mm', 'a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < pageElements.length; i++) {
    const el = pageElements[i];
    const canvas = await renderElementToCanvas(el, scale);

    const imgData = canvas.toDataURL('image/png');
    if (i > 0) {
      pdf.addPage();
    }

    pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');

    const elRect = el.getBoundingClientRect();
    const linkElements = el.querySelectorAll('[data-pdf-link]');
    linkElements.forEach((linkEl) => {
      const targetUrl = linkEl.getAttribute('data-pdf-link');
      if (!targetUrl || targetUrl === '#' || !targetUrl.startsWith('http')) return;

      let rect = linkEl.getBoundingClientRect();
      if (!rect || rect.width <= 0) {
        const parentTd = linkEl.closest('td');
        if (parentTd) rect = parentTd.getBoundingClientRect();
      }

      if (rect && elRect.width > 0 && elRect.height > 0) {
        const relX = rect.left - elRect.left;
        const relY = rect.top - elRect.top;
        const relW = rect.width;
        const relH = rect.height;

        const mmX = (relX / elRect.width) * pageWidth;
        const mmY = (relY / elRect.height) * pageHeight;
        const mmW = (relW / elRect.width) * pageWidth;
        const mmH = (relH / elRect.height) * pageHeight;

        const padX = 1.5;
        const padY = 1.0;
        const tapX = Math.max(0, mmX - padX);
        const tapY = Math.max(0, mmY - padY);
        const tapW = mmW + padX * 2;
        const tapH = mmH + padY * 2;

        pdf.link(tapX, tapY, tapW, tapH, { url: targetUrl });
      }
    });
  }

  const finalName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  pdf.save(finalName);
  return true;
};
