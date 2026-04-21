'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Download,
  ImageIcon,
  Loader2,
  Sparkles,
  User,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Link } from '@/core/i18n/navigation';
import { AIMediaType, AITaskStatus } from '@/extensions/ai/types';
import {
  ImageUploader,
  ImageUploaderValue,
  LazyImage,
} from '@/shared/blocks/common';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Progress } from '@/shared/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Textarea } from '@/shared/components/ui/textarea';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/shared/components/ui/toggle-group';
import { useAppContext } from '@/shared/contexts/app';
import { cn } from '@/shared/lib/utils';

import {
  buildEcommercePrompt,
  ECOMMERCE_BACKGROUND_PRESETS,
  ECOMMERCE_SHOT_PRESETS,
  ECOMMERCE_STYLE_PRESETS,
  EcommerceBackgroundId,
  EcommerceShotId,
  EcommerceStyleId,
} from './ecommerce-presets';
import {
  DEFAULT_IMAGE_PROVIDER,
  getAvailableImageModels,
  getDefaultImageModel,
  IMAGE_PROVIDER_OPTIONS,
  ImageGeneratorTab,
} from './image-catalog';
import { extractImageUrls, parseTaskResult } from './image-result';

interface ImageGeneratorProps {
  allowMultipleImages?: boolean;
  maxImages?: number;
  maxSizeMB?: number;
  srOnlyTitle?: string;
  className?: string;
  variant?: 'full' | 'hero';
}

interface GeneratedImage {
  id: string;
  url: string;
  provider?: string;
  model?: string;
  prompt?: string;
}

interface BackendTask {
  id: string;
  status: string;
  provider: string;
  model: string;
  prompt: string | null;
  taskInfo: string | null;
  taskResult: string | null;
}

const POLL_INTERVAL = 5000;
const GENERATION_TIMEOUT = 180000;
const MAX_PROMPT_LENGTH = 2000;

const IMAGE_SIZE_OPTIONS = [
  { value: '1:1', labelKey: 'square' },
  { value: '4:5', labelKey: 'portrait_45' },
  { value: '3:4', labelKey: 'portrait_34' },
  { value: '16:9', labelKey: 'landscape_169' },
] as const;

const QUALITY_OPTIONS = [
  { value: '1K', label: '1K' },
  { value: '2K', label: '2K' },
  { value: '4K', label: '4K' },
] as const;

const THINKING_LEVEL_OPTIONS = [
  { value: 'min', labelKey: 'min' },
  { value: 'auto', labelKey: 'auto' },
  { value: 'high', labelKey: 'high' },
] as const;

export function ImageGenerator({
  allowMultipleImages = true,
  maxImages = 9,
  maxSizeMB = 5,
  srOnlyTitle,
  className,
  variant = 'full',
}: ImageGeneratorProps) {
  const t = useTranslations('ai.image.generator');
  const isHeroVariant = variant === 'hero';

  const [activeTab, setActiveTab] =
    useState<ImageGeneratorTab>('text-to-image');
  const [costCredits, setCostCredits] = useState<number>(2);
  const [provider, setProvider] = useState(DEFAULT_IMAGE_PROVIDER);
  const [model, setModel] = useState(
    getDefaultImageModel('text-to-image', DEFAULT_IMAGE_PROVIDER)
  );
  const [productName, setProductName] = useState('');
  const [productDetails, setProductDetails] = useState('');
  const [extraRequirements, setExtraRequirements] = useState('');
  const [stylePreset, setStylePreset] =
    useState<EcommerceStyleId>('clean-studio');
  const [backgroundPreset, setBackgroundPreset] =
    useState<EcommerceBackgroundId>('pure-white');
  const [shotPreset, setShotPreset] = useState<EcommerceShotId>('hero-packshot');
  const [size, setSize] = useState('1:1');
  const [quality, setQuality] = useState('2K');
  const [thinkingLevel, setThinkingLevel] = useState('high');
  const [referenceImageItems, setReferenceImageItems] = useState<
    ImageUploaderValue[]
  >([]);
  const [referenceImageUrls, setReferenceImageUrls] = useState<string[]>([]);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [generationStartTime, setGenerationStartTime] = useState<number | null>(
    null
  );
  const [taskStatus, setTaskStatus] = useState<AITaskStatus | null>(null);
  const [downloadingImageId, setDownloadingImageId] = useState<string | null>(
    null
  );
  const [isMounted, setIsMounted] = useState(false);

  const { user, isCheckSign, setIsShowSignModal, fetchUserCredits } =
    useAppContext();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const remainingCredits = user?.credits?.remainingCredits ?? 0;
  const isTextToImageMode = activeTab === 'text-to-image';

  const composedPrompt = useMemo(
    () =>
      buildEcommercePrompt({
        productName,
        productDetails,
        extraRequirements,
        styleId: stylePreset,
        backgroundId: backgroundPreset,
        shotId: shotPreset,
        preserveReference: !isTextToImageMode,
      }),
    [
      activeTab,
      backgroundPreset,
      extraRequirements,
      isTextToImageMode,
      productDetails,
      productName,
      shotPreset,
      stylePreset,
    ]
  );

  const promptLength = composedPrompt.length;
  const isPromptTooLong = promptLength > MAX_PROMPT_LENGTH;

  const handleTabChange = (value: string) => {
    const tab = value as ImageGeneratorTab;
    setActiveTab(tab);
    setModel(getDefaultImageModel(tab, provider));
    setCostCredits(tab === 'text-to-image' ? 2 : 4);
  };

  const handleProviderChange = (value: string) => {
    setProvider(value);
    setModel(getDefaultImageModel(activeTab, value));
  };

  const taskStatusLabel = useMemo(() => {
    if (!taskStatus) {
      return '';
    }

    switch (taskStatus) {
      case AITaskStatus.PENDING:
        return t('status.pending');
      case AITaskStatus.PROCESSING:
        return t('status.processing');
      case AITaskStatus.SUCCESS:
        return t('status.success');
      case AITaskStatus.FAILED:
        return t('status.failed');
      default:
        return '';
    }
  }, [t, taskStatus]);

  const handleReferenceImagesChange = useCallback(
    (items: ImageUploaderValue[]) => {
      setReferenceImageItems(items);
      const uploadedUrls = items
        .filter((item) => item.status === 'uploaded' && item.url)
        .map((item) => item.url as string);
      setReferenceImageUrls(uploadedUrls);
    },
    []
  );

  const isReferenceUploading = useMemo(
    () => referenceImageItems.some((item) => item.status === 'uploading'),
    [referenceImageItems]
  );

  const hasReferenceUploadError = useMemo(
    () => referenceImageItems.some((item) => item.status === 'error'),
    [referenceImageItems]
  );

  const resetTaskState = useCallback(() => {
    setIsGenerating(false);
    setProgress(0);
    setTaskId(null);
    setGenerationStartTime(null);
    setTaskStatus(null);
  }, []);

  const pollTaskStatus = useCallback(
    async (id: string) => {
      try {
        if (
          generationStartTime &&
          Date.now() - generationStartTime > GENERATION_TIMEOUT
        ) {
          resetTaskState();
          toast.error(t('errors.timeout'));
          return true;
        }

        const resp = await fetch('/api/ai/query', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ taskId: id }),
        });

        if (!resp.ok) {
          throw new Error(`request failed with status: ${resp.status}`);
        }

        const { code, message, data } = await resp.json();
        if (code !== 0) {
          throw new Error(message || 'Query task failed');
        }

        const task = data as BackendTask;
        const currentStatus = task.status as AITaskStatus;
        setTaskStatus(currentStatus);

        const parsedResult = parseTaskResult(task.taskInfo);
        const imageUrls = extractImageUrls(parsedResult);

        if (currentStatus === AITaskStatus.PENDING) {
          setProgress((prev) => Math.max(prev, 20));
          return false;
        }

        if (currentStatus === AITaskStatus.PROCESSING) {
          if (imageUrls.length > 0) {
            setGeneratedImages(
              imageUrls.map((url, index) => ({
                id: `${task.id}-${index}`,
                url,
                provider: task.provider,
                model: task.model,
                prompt: task.prompt ?? undefined,
              }))
            );
            setProgress((prev) => Math.max(prev, 85));
          } else {
            setProgress((prev) => Math.min(prev + 10, 80));
          }
          return false;
        }

        if (currentStatus === AITaskStatus.SUCCESS) {
          if (imageUrls.length === 0) {
            toast.error(t('errors.no_images'));
          } else {
            setGeneratedImages(
              imageUrls.map((url, index) => ({
                id: `${task.id}-${index}`,
                url,
                provider: task.provider,
                model: task.model,
                prompt: task.prompt ?? undefined,
              }))
            );
            toast.success(t('success.generated'));
          }

          setProgress(100);
          resetTaskState();
          return true;
        }

        if (currentStatus === AITaskStatus.FAILED) {
          const errorMessage =
            parsedResult?.errorMessage || t('errors.generate_failed');
          toast.error(errorMessage);
          resetTaskState();

          fetchUserCredits();

          return true;
        }

        setProgress((prev) => Math.min(prev + 5, 95));
        return false;
      } catch (error: any) {
        console.error('Error polling image task:', error);
        toast.error(t('errors.query_failed', { message: error.message }));
        resetTaskState();

        fetchUserCredits();

        return true;
      }
    },
    [fetchUserCredits, generationStartTime, resetTaskState, t]
  );

  useEffect(() => {
    if (!taskId || !isGenerating) {
      return;
    }

    let cancelled = false;

    const tick = async () => {
      if (!taskId) {
        return;
      }
      const completed = await pollTaskStatus(taskId);
      if (completed) {
        cancelled = true;
      }
    };

    tick();

    const interval = setInterval(async () => {
      if (cancelled || !taskId) {
        clearInterval(interval);
        return;
      }
      const completed = await pollTaskStatus(taskId);
      if (completed) {
        clearInterval(interval);
      }
    }, POLL_INTERVAL);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [taskId, isGenerating, pollTaskStatus]);

  const handleGenerate = async () => {
    if (!user) {
      setIsShowSignModal(true);
      return;
    }

    if (remainingCredits < costCredits) {
      toast.error(t('errors.insufficient_credits'));
      return;
    }

    const trimmedProductName = productName.trim();
    if (!trimmedProductName) {
      toast.error(t('errors.product_required'));
      return;
    }

    if (!provider || !model) {
      toast.error(t('errors.provider_missing'));
      return;
    }

    if (!isTextToImageMode && referenceImageUrls.length === 0) {
      toast.error(t('errors.reference_required'));
      return;
    }

    if (!composedPrompt.trim()) {
      toast.error(t('errors.prompt_missing'));
      return;
    }

    setIsGenerating(true);
    setProgress(15);
    setTaskStatus(AITaskStatus.PENDING);
    setGeneratedImages([]);
    setGenerationStartTime(Date.now());

    try {
      const options: Record<string, any> = {
        size,
        quality,
        thinking_level: thinkingLevel,
      };

      if (!isTextToImageMode) {
        options.image_input = referenceImageUrls;
      }

      const resp = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mediaType: AIMediaType.IMAGE,
          scene: isTextToImageMode ? 'text-to-image' : 'image-to-image',
          provider,
          model,
          prompt: composedPrompt,
          options,
        }),
      });

      if (!resp.ok) {
        throw new Error(`request failed with status: ${resp.status}`);
      }

      const { code, message, data } = await resp.json();
      if (code !== 0) {
        throw new Error(message || 'Failed to create an image task');
      }

      const newTaskId = data?.id;
      if (!newTaskId) {
        throw new Error('Task id missing in response');
      }

      if (data.status === AITaskStatus.SUCCESS && data.taskInfo) {
        const parsedResult = parseTaskResult(data.taskInfo);
        const imageUrls = extractImageUrls(parsedResult);

        if (imageUrls.length > 0) {
          setGeneratedImages(
            imageUrls.map((url, index) => ({
              id: `${newTaskId}-${index}`,
              url,
              provider,
              model,
              prompt: composedPrompt,
            }))
          );
          toast.success(t('success.generated'));
          setProgress(100);
          resetTaskState();
          await fetchUserCredits();
          return;
        }
      }

      setTaskId(newTaskId);
      setProgress(25);

      await fetchUserCredits();
    } catch (error: any) {
      console.error('Failed to generate image:', error);
      toast.error(t('errors.generate_request_failed', { message: error.message }));
      resetTaskState();
    }
  };

  const handleDownloadImage = async (image: GeneratedImage) => {
    if (!image.url) {
      return;
    }

    try {
      setDownloadingImageId(image.id);
      const resp = await fetch(
        `/api/proxy/file?url=${encodeURIComponent(image.url)}`
      );
      if (!resp.ok) {
        throw new Error('Failed to fetch image');
      }

      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${image.id}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 200);
      toast.success(t('success.downloaded'));
    } catch (error) {
      console.error('Failed to download image:', error);
      toast.error(t('errors.download_failed'));
    } finally {
      setDownloadingImageId(null);
    }
  };

  const summaryCards = (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border p-4">
        <div className="text-muted-foreground text-xs">{t('summary.style')}</div>
        <div className="mt-2 text-sm font-medium">
          {t(`styles.${stylePreset.replace(/-/g, '_')}`)}
        </div>
      </div>
      <div className="rounded-xl border p-4">
        <div className="text-muted-foreground text-xs">
          {t('summary.background')}
        </div>
        <div className="mt-2 text-sm font-medium">
          {t(`backgrounds.${backgroundPreset.replace(/-/g, '_')}`)}
        </div>
      </div>
      <div className="rounded-xl border p-4">
        <div className="text-muted-foreground text-xs">
          {t('summary.aspect_ratio')}
        </div>
        <div className="mt-2 text-sm font-medium">{size}</div>
      </div>
    </div>
  );

  const previewContent =
    generatedImages.length > 0 ? (
      <div
        className={
          generatedImages.length === 1
            ? 'grid grid-cols-1 gap-6'
            : 'grid gap-6 sm:grid-cols-2'
        }
      >
        {generatedImages.map((image) => (
          <div key={image.id} className="space-y-3">
            <div
              className={
                generatedImages.length === 1
                  ? 'relative overflow-hidden rounded-lg border'
                  : 'relative aspect-square overflow-hidden rounded-lg border'
              }
            >
              <LazyImage
                src={image.url}
                alt={image.prompt || 'Generated image'}
                className={
                  generatedImages.length === 1
                    ? 'h-auto w-full'
                    : 'h-full w-full object-cover'
                }
              />

              <div className="absolute right-2 bottom-2 flex justify-end text-sm">
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => handleDownloadImage(image)}
                  disabled={downloadingImageId === image.id}
                >
                  {downloadingImageId === image.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="bg-muted mb-4 flex h-16 w-16 items-center justify-center rounded-full">
          <ImageIcon className="text-muted-foreground h-10 w-10" />
        </div>
        <p className="text-muted-foreground max-w-sm leading-6">
          {isGenerating ? t('ready_to_generate') : t('no_images_generated')}
        </p>
      </div>
    );

  if (isHeroVariant) {
    return (
      <div className={cn('w-full', className)}>
        <Card className="border-border/60 bg-background/90 shadow-xl backdrop-blur">
          <CardHeader className="pb-4">
            {srOnlyTitle && <h2 className="sr-only">{srOnlyTitle}</h2>}
            <CardTitle className="flex items-center gap-2 text-xl font-semibold">
              {t('title')}
            </CardTitle>
            <CardDescription>{t('description')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 pb-6">
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <TabsList className="bg-primary/10 grid w-full grid-cols-2">
                <TabsTrigger value="text-to-image">
                  {t('tabs.text-to-image')}
                </TabsTrigger>
                <TabsTrigger value="image-to-image">
                  {t('tabs.image-to-image')}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-2">
              <Label htmlFor="hero-product-name">{t('form.product_name')}</Label>
              <Input
                id="hero-product-name"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={t('form.product_name_placeholder')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="hero-product-details">
                {t('form.product_details')}
              </Label>
              <Textarea
                id="hero-product-details"
                value={productDetails}
                onChange={(e) => setProductDetails(e.target.value)}
                placeholder={t('form.product_details_placeholder')}
                className="min-h-24"
              />
            </div>

            {!isTextToImageMode && (
              <div className="space-y-4">
                <ImageUploader
                  title={t('form.reference_image')}
                  allowMultiple={allowMultipleImages}
                  maxImages={allowMultipleImages ? maxImages : 1}
                  maxSizeMB={maxSizeMB}
                  onChange={handleReferenceImagesChange}
                  emptyHint={t('form.reference_image_placeholder')}
                />

                {hasReferenceUploadError && (
                  <p className="text-destructive text-xs">
                    {t('form.some_images_failed_to_upload')}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t('form.style')}</Label>
                <Select
                  value={stylePreset}
                  onValueChange={(value) =>
                    setStylePreset(value as EcommerceStyleId)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ECOMMERCE_STYLE_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {t(`styles.${preset.labelKey}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{t('form.background')}</Label>
                <Select
                  value={backgroundPreset}
                  onValueChange={(value) =>
                    setBackgroundPreset(value as EcommerceBackgroundId)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ECOMMERCE_BACKGROUND_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {t(`backgrounds.${preset.labelKey}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t('form.shot')}</Label>
                <Select
                  value={shotPreset}
                  onValueChange={(value) => setShotPreset(value as EcommerceShotId)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ECOMMERCE_SHOT_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {t(`shots.${preset.labelKey}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{t('form.aspect_ratio')}</Label>
                <Select value={size} onValueChange={setSize}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {IMAGE_SIZE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {t(`aspect_ratios.${option.labelKey}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="hero-extra-requirements">
                {t('form.extra_requirements')}
              </Label>
              <Textarea
                id="hero-extra-requirements"
                value={extraRequirements}
                onChange={(e) => setExtraRequirements(e.target.value)}
                placeholder={t('form.extra_requirements_placeholder')}
                className="min-h-20"
              />
              {isPromptTooLong && (
                <p className="text-destructive text-xs">
                  {t('form.prompt_too_long')}
                </p>
              )}
            </div>

            {!isMounted ? (
              <Button className="w-full" disabled size="lg">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('loading')}
              </Button>
            ) : isCheckSign ? (
              <Button className="w-full" disabled size="lg">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('checking_account')}
              </Button>
            ) : user ? (
              <Button
                size="lg"
                className="w-full"
                onClick={handleGenerate}
                disabled={
                  isGenerating ||
                  !productName.trim() ||
                  isPromptTooLong ||
                  isReferenceUploading ||
                  hasReferenceUploadError
                }
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t('generating')}
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    {t('generate')}
                  </>
                )}
              </Button>
            ) : (
              <Button
                size="lg"
                className="w-full"
                onClick={() => setIsShowSignModal(true)}
              >
                <User className="mr-2 h-4 w-4" />
                {t('sign_in_to_generate')}
              </Button>
            )}

            {!isMounted ? (
              <div className="flex items-center justify-between text-sm">
                <span className="text-primary">
                  {t('credits_cost', { credits: costCredits })}
                </span>
                <span>{t('credits_remaining', { credits: 0 })}</span>
              </div>
            ) : user && remainingCredits > 0 ? (
              <div className="flex items-center justify-between text-sm">
                <span className="text-primary">
                  {t('credits_cost', { credits: costCredits })}
                </span>
                <span>
                  {t('credits_remaining', { credits: remainingCredits })}
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-primary">
                    {t('credits_cost', { credits: costCredits })}
                  </span>
                  <span>
                    {t('credits_remaining', { credits: remainingCredits })}
                  </span>
                </div>
                <Link href="/pricing">
                  <Button variant="outline" className="w-full" size="lg">
                    <CreditCard className="mr-2 h-4 w-4" />
                    {t('buy_credits')}
                  </Button>
                </Link>
              </div>
            )}

            {isGenerating && (
              <div className="space-y-2 rounded-lg border p-4">
                <div className="flex items-center justify-between text-sm">
                  <span>{t('progress')}</span>
                  <span>{progress}%</span>
                </div>
                <Progress value={progress} />
                {taskStatusLabel && (
                  <p className="text-muted-foreground text-center text-xs">
                    {taskStatusLabel}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-4 rounded-2xl border p-4">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold">
                  <ImageIcon className="h-4 w-4" />
                  {t('generated_images')}
                </h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  {t('preview_description')}
                </p>
              </div>
              {summaryCards}
              {previewContent}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <section className={cn('py-16 md:py-24', className)}>
      <div className="container">
        <div className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <Card>
              <CardHeader>
                {srOnlyTitle && <h2 className="sr-only">{srOnlyTitle}</h2>}
                <CardTitle className="flex items-center gap-2 text-xl font-semibold">
                  {t('title')}
                </CardTitle>
                <CardDescription>{t('description')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 pb-8">
                <Tabs value={activeTab} onValueChange={handleTabChange}>
                  <TabsList className="bg-primary/10 grid w-full grid-cols-2">
                    <TabsTrigger value="text-to-image">
                      {t('tabs.text-to-image')}
                    </TabsTrigger>
                    <TabsTrigger value="image-to-image">
                      {t('tabs.image-to-image')}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{t('form.provider')}</Label>
                    <Select value={provider} onValueChange={handleProviderChange}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t('form.select_provider')} />
                      </SelectTrigger>
                      <SelectContent>
                        {IMAGE_PROVIDER_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t('form.model')}</Label>
                    <Select value={model} onValueChange={setModel}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t('form.select_model')} />
                      </SelectTrigger>
                      <SelectContent>
                        {getAvailableImageModels(activeTab, provider).map(
                          (option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="product-name">{t('form.product_name')}</Label>
                  <Input
                    id="product-name"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder={t('form.product_name_placeholder')}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="product-details">
                    {t('form.product_details')}
                  </Label>
                  <Textarea
                    id="product-details"
                    value={productDetails}
                    onChange={(e) => setProductDetails(e.target.value)}
                    placeholder={t('form.product_details_placeholder')}
                    className="min-h-24"
                  />
                </div>

                {!isTextToImageMode && (
                  <div className="space-y-4">
                    <ImageUploader
                      title={t('form.reference_image')}
                      allowMultiple={allowMultipleImages}
                      maxImages={allowMultipleImages ? maxImages : 1}
                      maxSizeMB={maxSizeMB}
                      onChange={handleReferenceImagesChange}
                      emptyHint={t('form.reference_image_placeholder')}
                    />

                    {hasReferenceUploadError && (
                      <p className="text-destructive text-xs">
                        {t('form.some_images_failed_to_upload')}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <Label>{t('form.style')}</Label>
                    <span className="text-muted-foreground text-xs">
                      {t('form.style_hint')}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {ECOMMERCE_STYLE_PRESETS.map((preset) => {
                      const selected = preset.id === stylePreset;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setStylePreset(preset.id)}
                          className={cn(
                            'rounded-xl border p-4 text-left transition-colors',
                            selected
                              ? 'border-primary bg-primary/5 shadow-sm'
                              : 'hover:border-primary/40 hover:bg-muted/40'
                          )}
                        >
                          <div className="text-sm font-medium">
                            {t(`styles.${preset.labelKey}`)}
                          </div>
                          <div className="text-muted-foreground mt-1 text-xs leading-5">
                            {t(`styles.${preset.descriptionKey}`)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <Label>{t('form.background')}</Label>
                    <span className="text-muted-foreground text-xs">
                      {t('form.background_hint')}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {ECOMMERCE_BACKGROUND_PRESETS.map((preset) => {
                      const selected = preset.id === backgroundPreset;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setBackgroundPreset(preset.id)}
                          className={cn(
                            'rounded-xl border p-4 text-left transition-colors',
                            selected
                              ? 'border-primary bg-primary/5 shadow-sm'
                              : 'hover:border-primary/40 hover:bg-muted/40'
                          )}
                        >
                          <div className="text-sm font-medium">
                            {t(`backgrounds.${preset.labelKey}`)}
                          </div>
                          <div className="text-muted-foreground mt-1 text-xs leading-5">
                            {t(`backgrounds.${preset.descriptionKey}`)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <Label>{t('form.shot')}</Label>
                    <span className="text-muted-foreground text-xs">
                      {t('form.shot_hint')}
                    </span>
                  </div>
                  <ToggleGroup
                    type="single"
                    value={shotPreset}
                    onValueChange={(value) =>
                      value && setShotPreset(value as EcommerceShotId)
                    }
                    variant="outline"
                    className="grid w-full grid-cols-2"
                  >
                    {ECOMMERCE_SHOT_PRESETS.map((preset) => (
                      <ToggleGroupItem
                        key={preset.id}
                        value={preset.id}
                        className="h-auto min-h-16 flex-col items-start px-4 py-3 text-left"
                      >
                        <span className="w-full text-sm font-medium">
                          {t(`shots.${preset.labelKey}`)}
                        </span>
                        <span className="text-muted-foreground mt-1 w-full text-xs leading-5">
                          {t(`shots.${preset.descriptionKey}`)}
                        </span>
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label>{t('form.aspect_ratio')}</Label>
                    <Select value={size} onValueChange={setSize}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {IMAGE_SIZE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {t(`aspect_ratios.${option.labelKey}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t('form.quality')}</Label>
                    <Select value={quality} onValueChange={setQuality}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUALITY_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t('form.thinking_level')}</Label>
                    <Select
                      value={thinkingLevel}
                      onValueChange={setThinkingLevel}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {THINKING_LEVEL_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {t(`thinking_levels.${option.labelKey}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="extra-requirements">
                    {t('form.extra_requirements')}
                  </Label>
                  <Textarea
                    id="extra-requirements"
                    value={extraRequirements}
                    onChange={(e) => setExtraRequirements(e.target.value)}
                    placeholder={t('form.extra_requirements_placeholder')}
                    className="min-h-24"
                  />
                </div>

                <div className="space-y-2 rounded-xl border p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="composed-prompt">{t('form.prompt_preview')}</Label>
                    <span className="text-muted-foreground text-xs">
                      {promptLength} / {MAX_PROMPT_LENGTH}
                    </span>
                  </div>
                  <Textarea
                    id="composed-prompt"
                    value={composedPrompt}
                    readOnly
                    className="text-muted-foreground min-h-36"
                  />
                  <div className="text-muted-foreground text-xs leading-5">
                    {isPromptTooLong
                      ? t('form.prompt_too_long')
                      : t('form.prompt_preview_hint')}
                  </div>
                </div>

                {!isMounted ? (
                  <Button className="w-full" disabled size="lg">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t('loading')}
                  </Button>
                ) : isCheckSign ? (
                  <Button className="w-full" disabled size="lg">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t('checking_account')}
                  </Button>
                ) : user ? (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={handleGenerate}
                    disabled={
                      isGenerating ||
                      !productName.trim() ||
                      isPromptTooLong ||
                      isReferenceUploading ||
                      hasReferenceUploadError
                    }
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {t('generating')}
                      </>
                    ) : (
                      <>
                        <Sparkles className="mr-2 h-4 w-4" />
                        {t('generate')}
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => setIsShowSignModal(true)}
                  >
                    <User className="mr-2 h-4 w-4" />
                    {t('sign_in_to_generate')}
                  </Button>
                )}

                {!isMounted ? (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-primary">
                      {t('credits_cost', { credits: costCredits })}
                    </span>
                    <span>{t('credits_remaining', { credits: 0 })}</span>
                  </div>
                ) : user && remainingCredits > 0 ? (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-primary">
                      {t('credits_cost', { credits: costCredits })}
                    </span>
                    <span>
                      {t('credits_remaining', { credits: remainingCredits })}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-primary">
                        {t('credits_cost', { credits: costCredits })}
                      </span>
                      <span>
                        {t('credits_remaining', { credits: remainingCredits })}
                      </span>
                    </div>
                    <Link href="/pricing">
                      <Button variant="outline" className="w-full" size="lg">
                        <CreditCard className="mr-2 h-4 w-4" />
                        {t('buy_credits')}
                      </Button>
                    </Link>
                  </div>
                )}

                {isGenerating && (
                  <div className="space-y-2 rounded-lg border p-4">
                    <div className="flex items-center justify-between text-sm">
                      <span>{t('progress')}</span>
                      <span>{progress}%</span>
                    </div>
                    <Progress value={progress} />
                    {taskStatusLabel && (
                      <p className="text-muted-foreground text-center text-xs">
                        {taskStatusLabel}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl font-semibold">
                  <ImageIcon className="h-5 w-5" />
                  {t('generated_images')}
                </CardTitle>
                <CardDescription>{t('preview_description')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 pb-8">
                {summaryCards}
                {previewContent}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}
