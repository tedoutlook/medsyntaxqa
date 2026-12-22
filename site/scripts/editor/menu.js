// The EDITOR's dropdown menu

/* When the user clicks on the button,
toggle between hiding and showing the dropdown content */
function toggleMenu() {
    /** @type {HTMLElement} */ (document.getElementById("menu-dropdown")).classList.toggle("show");
}

/** The dropdown menu's listeners. */
export function setUpMenu() {
    /** @type {HTMLElement} */ (document.querySelector('.dropbtn')).addEventListener('click', toggleMenu);
    window.addEventListener('click', closeMenuOnClickOutside);
}

// Close the dropdown if the user clicks outside of it
/** @param {MouseEvent} event */
function closeMenuOnClickOutside(event) {
    // A click on the page: its target is an element.
    if (!/** @type {Element} */ (event.target).matches('.dropbtn')) {
        const dropdowns = document.getElementsByClassName("dropdown-content");
        let i;
        for (i = 0; i < dropdowns.length; i++) {
            const openDropdown = dropdowns[i];
            if (openDropdown.classList.contains('show')) {
                openDropdown.classList.remove('show');
            }
        }
    }
}
