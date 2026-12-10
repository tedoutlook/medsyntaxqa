// The EDITOR's dropdown menu

/* When the user clicks on the button,
toggle between hiding and showing the dropdown content */
function toggleMenu() {
    document.getElementById("menu-dropdown").classList.toggle("show");
}

export function setUpMenu() {
    document.querySelector('.dropbtn').addEventListener('click', toggleMenu);
    window.addEventListener('click', closeMenuOnClickOutside);
}

// Close the dropdown if the user clicks outside of it
function closeMenuOnClickOutside(event) {
    if (!event.target.matches('.dropbtn')) {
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
