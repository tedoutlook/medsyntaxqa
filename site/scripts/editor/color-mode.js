let grayscale = false;
const colorModeRadios = document.querySelectorAll('#colors input[name="color-mode"]');
for (const radio of colorModeRadios) {
    radio.addEventListener('change', function () {
        if (this.value === '1') {
            $("#search-string").css("filter", "");
            grayscale = false;
        } else if (this.value === '2') {
            $("#search-string").css("filter", "grayscale(100%)");
            grayscale = true;
        }
    });
}
