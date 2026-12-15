function fitCards() {
  document.querySelectorAll('.card').forEach(card => {
    const text = card.querySelector('p');
    text.style.fontSize = '';
    let size = parseFloat(getComputedStyle(text).fontSize);
    while (card.scrollHeight > card.clientHeight && size > 12) {
      size -= 0.5;
      text.style.fontSize = size + 'px';
    }
  });
}

fitCards();
document.fonts.ready.then(fitCards);
window.addEventListener('resize', fitCards);