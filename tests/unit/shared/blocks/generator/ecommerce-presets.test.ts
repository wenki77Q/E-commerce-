import { describe, expect, it } from 'vitest';

import { buildEcommercePrompt } from '@/shared/blocks/generator/ecommerce-presets';

describe('ecommerce-presets', () => {
  it('builds a premium ecommerce prompt for text-to-image', () => {
    const prompt = buildEcommercePrompt({
      productName: 'stainless steel water bottle',
      productDetails: 'matte black finish, vacuum insulated, minimalist logo',
      extraRequirements: 'show premium condensation and a luxury sportswear vibe',
      styleId: 'tech-premium',
      backgroundId: 'dark-reflection',
      shotId: 'hero-packshot',
    });

    expect(prompt).toContain(
      'Create a professional ecommerce product image for stainless steel water bottle.'
    );
    expect(prompt).toContain('premium consumer electronics advertising');
    expect(prompt).toContain('dark reflective premium background');
    expect(prompt).toContain('hero packshot composition');
    expect(prompt).toContain('no watermark');
  });

  it('preserves reference product identity for image-to-image', () => {
    const prompt = buildEcommercePrompt({
      productName: 'facial serum bottle',
      styleId: 'beauty-minimal',
      backgroundId: 'marble-pedestal',
      shotId: 'close-up-detail',
      preserveReference: true,
    });

    expect(prompt).toContain(
      'Use the uploaded reference image as the source product.'
    );
    expect(prompt).toContain('Preserve the real product shape');
  });

  it('returns an empty prompt when the product name is missing', () => {
    expect(
      buildEcommercePrompt({
        productName: '   ',
        styleId: 'clean-studio',
        backgroundId: 'pure-white',
        shotId: 'hero-packshot',
      })
    ).toBe('');
  });
});
