(() => {
  'use strict';
  const number = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 2});
  const money = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 0});
  document.querySelectorAll('#wmCatalogCalc[data-wm-range-calc]:not([data-calc-mode])').forEach((root) => {
    const unit = root.dataset.unit;
    if (unit !== 'ft' && unit !== 'sqft') return;
    const base = unit === 'ft' ? 'running ft' : 'sq ft';
    const sizeField = root.querySelector('#catalogCalcSize');
    const type = root.querySelector('#catalogCalcType');
    const button = root.querySelector('#catalogCalcBtn');
    const result = root.querySelector('#catalogCalcResult');
    if (!sizeField || !type || !button || !result) return;
    root.querySelector('#catalogCalcCity')?.closest('.catalog-calc-field')?.setAttribute('hidden', '');
    const show = () => {
      const size = sizeField.valueAsNumber;
      const r = type.selectedOptions[0]?.dataset;
      const min = Number(r?.min), max = Number(r?.max);
      const low = Math.round(size * min), high = Math.round(size * max);
      const msg = sizeField.checkValidity() && Number.isFinite(size) && size > 0
        ? min > 0 && max >= min && Number.isSafeInteger(low) && Number.isSafeInteger(high)
          ? `Indicative range for ${number.format(size)} ${base}: ₹${money.format(low)}–₹${money.format(high)} before GST. ${unit === 'ft' ? 'Profile supply only. ' : 'Telangana fitting basis. '}Delivery extra.`
          : 'This selection needs a project quote.'
        : `Enter a valid ${unit === 'ft' ? 'length in running feet' : 'area in square feet'}.`;
      result.textContent = msg;
      result.classList.add('is-visible');
    };
    button.addEventListener('click', show);
    const changed = () => { if (result.classList.contains('is-visible')) show(); };
    sizeField.addEventListener('input', changed);
    type.addEventListener('change', changed);
  });
})();
