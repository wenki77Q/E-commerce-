import { getTranslations, setRequestLocale } from 'next-intl/server';

import { getThemePage } from '@/core/theme';
import { ImageGenerator } from '@/shared/blocks/generator';
import { DynamicPage } from '@/shared/types/blocks/landing';

export const revalidate = 3600;

export default async function LandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations('pages.index');

  // get page data
  const rawPage: DynamicPage = t.raw('page');
  const sections: Record<string, any> = rawPage.sections
    ? { ...rawPage.sections }
    : {};
  if (sections.hero) {
    sections.hero = {
      ...sections.hero,
      panel_component: (
        <ImageGenerator variant="hero" srOnlyTitle={sections.hero.title} />
      ),
    };
  }
  const page: DynamicPage = {
    ...rawPage,
    sections,
  };

  // load page component
  const Page = await getThemePage('dynamic-page');

  return <Page locale={locale} page={page} />;
}
