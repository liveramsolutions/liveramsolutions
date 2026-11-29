const shareEmailBtn = document.getElementById("share-email-btn");
const shareTextBtn = document.getElementById("share-text-btn");
const shareMoreBtn = document.getElementById("share-more-btn");

const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;

function buildShareText() {
  const year = new Date().getFullYear();
  const gap = "\n.\n".repeat(25);
  return `Hi ${activeModalGiverName}! Your Kris Kringle ${year} gift partner is below. Make sure nobody is looking, then scroll down 👇${gap}\n🎁 ${activeModalReceiverName} 🎁\n\nShhh, keep it a secret! 🤫`;
}

if (isTouchDevice) {
  shareTextBtn.classList.remove("hidden");
  if (navigator.share) shareMoreBtn.classList.remove("hidden");
}

shareEmailBtn.addEventListener("click", () => {
  const subject = encodeURIComponent(`Your Kris Kringle ${new Date().getFullYear()} match`);
  const body = encodeURIComponent(buildShareText());
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
});

shareTextBtn.addEventListener("click", () => {
  window.location.href = `sms:?&body=${encodeURIComponent(buildShareText())}`;
});

shareMoreBtn.addEventListener("click", () => {
  navigator.share({ title: "Kris Kringle", text: buildShareText() }).catch(() => {});
});