const deck = document.querySelector("#pricing-cards");
const picker = document.querySelector(".pricing-picker");
const cards = [...deck.querySelectorAll(".pricing-card")];
const buttons = [...picker.querySelectorAll("button")];
const compact = matchMedia("screen and (max-width: 860px)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

function cardPosition(index) {
    if (index === 0) return 0;
    if (index === cards.length - 1) return deck.scrollWidth - deck.clientWidth;

    const bounds = deck.getBoundingClientRect();
    const card = cards[index].getBoundingClientRect();
    return deck.scrollLeft + card.left - bounds.left - (deck.clientWidth - card.width) / 2;
}

function updateSelection() {
    if (!compact.matches) return;

    let closest = 0;
    let distance = Infinity;
    cards.forEach((_, index) => {
        const gap = Math.abs(deck.scrollLeft - cardPosition(index));
        if (gap < distance) {
            distance = gap;
            closest = index;
        }
    });

    buttons.forEach((button, index) => {
        if (index === closest) {
            if (!button.hasAttribute("aria-current")) button.setAttribute("aria-current", "true");
        }
        else button.removeAttribute("aria-current");
    });
}

buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
        deck.scrollTo({ left: cardPosition(index), behavior: reduceMotion.matches ? "instant" : "smooth" });
    });
});

function syncLayout() {
    picker.hidden = !compact.matches;
    updateSelection();
}

deck.addEventListener("scroll", updateSelection, { passive: true });
compact.addEventListener("change", syncLayout);
if ("ResizeObserver" in window) new ResizeObserver(updateSelection).observe(deck);
syncLayout();

const billingSwitch = deck.querySelector(".plan-billing-switch");
const billingOptions = [...billingSwitch.querySelectorAll("button")].map(button => ({
    button,
    price: document.getElementById(button.getAttribute("aria-controls")),
}));

function selectBilling(selectedButton) {
    billingOptions.forEach(({ button, price }) => {
        const selected = button === selectedButton;
        button.setAttribute("aria-pressed", String(selected));
        price.hidden = !selected;
    });
}

billingOptions.forEach(({ button }) => {
    button.addEventListener("click", () => selectBilling(button));
});

selectBilling(billingSwitch.querySelector('[aria-pressed="true"]'));
billingSwitch.hidden = false;
