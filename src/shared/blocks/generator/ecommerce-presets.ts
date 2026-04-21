export type EcommerceStyleId =
  | 'clean-studio'
  | 'luxury-editorial'
  | 'natural-lifestyle'
  | 'beauty-minimal'
  | 'tech-premium'
  | 'food-commercial';

export type EcommerceBackgroundId =
  | 'pure-white'
  | 'soft-gradient'
  | 'marble-pedestal'
  | 'dark-reflection'
  | 'sunlit-home'
  | 'botanical';

export type EcommerceShotId =
  | 'hero-packshot'
  | 'close-up-detail'
  | 'flat-lay'
  | 'in-use';

export interface EcommerceStylePreset {
  id: EcommerceStyleId;
  labelKey: string;
  descriptionKey: string;
  prompt: string;
}

export interface EcommerceBackgroundPreset {
  id: EcommerceBackgroundId;
  labelKey: string;
  descriptionKey: string;
  prompt: string;
}

export interface EcommerceShotPreset {
  id: EcommerceShotId;
  labelKey: string;
  descriptionKey: string;
  prompt: string;
}

export interface EcommercePromptOptions {
  productName: string;
  productDetails?: string;
  extraRequirements?: string;
  styleId: EcommerceStyleId;
  backgroundId: EcommerceBackgroundId;
  shotId: EcommerceShotId;
  preserveReference?: boolean;
}

export const ECOMMERCE_STYLE_PRESETS: EcommerceStylePreset[] = [
  {
    id: 'clean-studio',
    labelKey: 'clean_studio',
    descriptionKey: 'clean_studio_description',
    prompt:
      'clean premium studio product photography, polished commercial retouching, balanced lighting, premium DTC brand look',
  },
  {
    id: 'luxury-editorial',
    labelKey: 'luxury_editorial',
    descriptionKey: 'luxury_editorial_description',
    prompt:
      'luxury editorial campaign aesthetic, dramatic sculpted light, refined highlights, premium magazine-grade styling',
  },
  {
    id: 'natural-lifestyle',
    labelKey: 'natural_lifestyle',
    descriptionKey: 'natural_lifestyle_description',
    prompt:
      'warm lifestyle commercial photography, natural daylight, believable environment, aspirational but realistic premium shopping mood',
  },
  {
    id: 'beauty-minimal',
    labelKey: 'beauty_minimal',
    descriptionKey: 'beauty_minimal_description',
    prompt:
      'minimal skincare and beauty campaign aesthetic, soft diffused lighting, elegant shadows, clean premium surfaces',
  },
  {
    id: 'tech-premium',
    labelKey: 'tech_premium',
    descriptionKey: 'tech_premium_description',
    prompt:
      'premium consumer electronics advertising, crisp reflective materials, precise edges, sophisticated modern lighting',
  },
  {
    id: 'food-commercial',
    labelKey: 'food_commercial',
    descriptionKey: 'food_commercial_description',
    prompt:
      'commercial food photography, appetizing styling, high-end menu campaign polish, fresh textures and rich detail',
  },
];

export const ECOMMERCE_BACKGROUND_PRESETS: EcommerceBackgroundPreset[] = [
  {
    id: 'pure-white',
    labelKey: 'pure_white',
    descriptionKey: 'pure_white_description',
    prompt:
      'seamless pure white ecommerce background, subtle natural shadow, catalog-ready composition',
  },
  {
    id: 'soft-gradient',
    labelKey: 'soft_gradient',
    descriptionKey: 'soft_gradient_description',
    prompt:
      'soft premium gradient backdrop, tasteful studio atmosphere, modern brand-forward color transition',
  },
  {
    id: 'marble-pedestal',
    labelKey: 'marble_pedestal',
    descriptionKey: 'marble_pedestal_description',
    prompt:
      'elegant marble pedestal set, premium textured surfaces, upscale luxury display scene',
  },
  {
    id: 'dark-reflection',
    labelKey: 'dark_reflection',
    descriptionKey: 'dark_reflection_description',
    prompt:
      'dark reflective premium background, controlled highlights, cinematic glossy luxury environment',
  },
  {
    id: 'sunlit-home',
    labelKey: 'sunlit_home',
    descriptionKey: 'sunlit_home_description',
    prompt:
      'sunlit home interior background, natural window light, warm and credible lifestyle setting',
  },
  {
    id: 'botanical',
    labelKey: 'botanical',
    descriptionKey: 'botanical_description',
    prompt:
      'soft botanical set dressing, premium natural props, fresh calming commercial background',
  },
];

export const ECOMMERCE_SHOT_PRESETS: EcommerceShotPreset[] = [
  {
    id: 'hero-packshot',
    labelKey: 'hero_packshot',
    descriptionKey: 'hero_packshot_description',
    prompt:
      'hero packshot composition, product centered, clear silhouette, main product fully visible, ad-ready framing',
  },
  {
    id: 'close-up-detail',
    labelKey: 'close_up_detail',
    descriptionKey: 'close_up_detail_description',
    prompt:
      'close-up detail shot, premium texture emphasis, tactile materials, sharp focus on craftsmanship',
  },
  {
    id: 'flat-lay',
    labelKey: 'flat_lay',
    descriptionKey: 'flat_lay_description',
    prompt:
      'clean top-down flat lay composition, neatly art directed spacing, modern marketplace presentation',
  },
  {
    id: 'in-use',
    labelKey: 'in_use',
    descriptionKey: 'in_use_description',
    prompt:
      'in-use commercial scene, product shown in a believable usage context, conversion-focused lifestyle framing',
  },
];

export function getEcommerceStylePreset(styleId: EcommerceStyleId) {
  return (
    ECOMMERCE_STYLE_PRESETS.find((preset) => preset.id === styleId) ??
    ECOMMERCE_STYLE_PRESETS[0]
  );
}

export function getEcommerceBackgroundPreset(backgroundId: EcommerceBackgroundId) {
  return (
    ECOMMERCE_BACKGROUND_PRESETS.find((preset) => preset.id === backgroundId) ??
    ECOMMERCE_BACKGROUND_PRESETS[0]
  );
}

export function getEcommerceShotPreset(shotId: EcommerceShotId) {
  return (
    ECOMMERCE_SHOT_PRESETS.find((preset) => preset.id === shotId) ??
    ECOMMERCE_SHOT_PRESETS[0]
  );
}

export function buildEcommercePrompt({
  productName,
  productDetails,
  extraRequirements,
  styleId,
  backgroundId,
  shotId,
  preserveReference = false,
}: EcommercePromptOptions) {
  const product = productName.trim();
  if (!product) {
    return '';
  }

  const details = productDetails?.trim();
  const requirements = extraRequirements?.trim();

  const style = getEcommerceStylePreset(styleId);
  const background = getEcommerceBackgroundPreset(backgroundId);
  const shot = getEcommerceShotPreset(shotId);

  const sections = [
    `Create a professional ecommerce product image for ${product}.`,
    details ? `Product details: ${details}.` : '',
    preserveReference
      ? 'Use the uploaded reference image as the source product. Preserve the real product shape, materials, branding placement, color family, and packaging silhouette while upgrading the overall commercial presentation.'
      : '',
    `Visual style: ${style.prompt}.`,
    `Background direction: ${background.prompt}.`,
    `Composition: ${shot.prompt}.`,
    requirements ? `Extra requirements: ${requirements}.` : '',
    'Output requirements: photorealistic, commercially polished, premium advertising quality, accurate product proportions, realistic materials, crisp edges, refined reflections, clean shadows, no clutter, no extra unrelated objects, no cropped product, no deformed packaging, no watermark, no text overlay, no collage.',
  ].filter(Boolean);

  return sections.join(' ');
}
