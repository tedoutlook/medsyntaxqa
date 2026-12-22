// The help image: clicking it shows it enlarged in a modal, with its "alt" text as a caption.
/** The help image's listeners. */
export function setUpHelpImage() {
    // All in the EDITOR's page.
    const helpImageModal = /** @type {HTMLElement} */ (document.getElementById("help-image-modal"));
    const helpImage = /** @type {HTMLImageElement} */ (document.getElementById("help-image"));
    const helpImageLarge = /** @type {HTMLImageElement} */ (document.getElementById("help-image-large"));
    const helpImageCaption = /** @type {HTMLElement} */ (document.getElementById("help-image-caption"));
    helpImage.onclick = function () {
        helpImageModal.style.display = "block";
        helpImageLarge.src = helpImage.src;
        helpImageCaption.innerHTML = helpImage.alt;
    }

    // Clicking the close (x) or anywhere in the modal closes it.
    const helpImageClose = /** @type {HTMLElement} */ (helpImageModal.getElementsByClassName("close")[0]);
    helpImageClose.onclick = function () {
        helpImageModal.style.display = "none";
    }
    helpImageModal.onclick = function () {
        helpImageModal.style.display = "none";
    }
}
