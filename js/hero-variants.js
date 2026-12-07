(() => {
    const cycler = document.querySelector('[data-hero-cycler]');
    if (!cycler) return;

    const imgs = Array.from(cycler.querySelectorAll('img[data-variants]'));
    if (imgs.length === 0) return;

    const variants = imgs.map((img) =>
        img.dataset.variants.split(',').map((s) => s.trim()).filter(Boolean)
    );
    const length = Math.min(...variants.map((list) => list.length));
    if (length < 2) return;

    // The WebP <source> in each <picture> is the file browsers actually show, so
    // it has to change together with the PNG fallback on the <img>.
    const webpSource = (img) => {
        const picture = img.closest('picture');
        return picture ? picture.querySelector('source[type="image/webp"]') : null;
    };

    let index = 0;
    const advance = () => {
        index = (index + 1) % length;
        imgs.forEach((img, i) => {
            const name = variants[i][index];
            img.src = `assets/${name}.png`;
            const source = webpSource(img);
            if (source) source.srcset = `assets/${name}.webp`;
        });
    };

    cycler.addEventListener('click', advance);
    cycler.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            advance();
        }
    });
})();
