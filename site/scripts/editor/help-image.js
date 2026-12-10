// The help image: clicking it shows it enlarged in a modal, with its "alt" text as a caption.
export function setUpHelpImage() {
    const helpImageModal = document.getElementById("help-image-modal");
    const helpImage = document.getElementById("help-image");
    const helpImageLarge = document.getElementById("help-image-large");
    const helpImageCaption = document.getElementById("help-image-caption");
    helpImage.onclick = function () {
        helpImageModal.style.display = "block";
        helpImageLarge.src = this.src;
        helpImageCaption.innerHTML = this.alt;
    }

    // Clicking the close (x) or anywhere in the modal closes it.
    const helpImageClose = helpImageModal.getElementsByClassName("close")[0];
    helpImageClose.onclick = function () {
        helpImageModal.style.display = "none";
    }
    helpImageModal.onclick = function () {
        helpImageModal.style.display = "none";
    }
}
