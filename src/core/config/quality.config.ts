import { t } from '@/core/i18n';

export type QualityLevel = 'low' | 'medium' | 'high';

export interface PostProcessingConfig {
  enabled: boolean;
  /** MSAA del composer (0 = desactivado; costoso en móviles). */
  multisampling: number;
  bloom: {
    intensity: number;
    luminanceThreshold: number;
  };
  /**
   * Half-resolution N8AO pass (issue #196): grounds architectural crevices
   * (arches, columns, riveted beams). Absent = the pass never runs (low/
   * medium budgets). Only `high` enables it; `halfRes` halves the AO render
   * target, roughly quarter the AO cost.
   */
  ao?: {
    enabled: boolean;
    halfRes: boolean;
    /** World-space AO radius (m). */
    radius: number;
    intensity: number;
    distanceFalloff: number;
    denoiseRadius: number;
    quality: 'performance' | 'low' | 'medium' | 'high';
  };
}

export interface QualityPreset {
  label: string;
  /** Rango de device pixel ratio [mínimo, máximo]. */
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  postProcessing: PostProcessingConfig;
}

/**
 * Presets de calidad. Todo el render (DPR, sombras, post-procesado) se deriva
 * del preset activo: cambiar de nivel no exige tocar la escena.
 */
export const QUALITY_CONFIG: Record<QualityLevel, QualityPreset> = {
  low: {
    label: t('quality.label.low'),
    dpr: [0.6, 1],
    shadows: false,
    shadowMapSize: 512,
    postProcessing: {
      enabled: false,
      multisampling: 0,
      bloom: { intensity: 0, luminanceThreshold: 1 },
    },
  },
  medium: {
    label: t('quality.label.medium'),
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 1024,
    postProcessing: {
      enabled: true,
      multisampling: 0,
      bloom: { intensity: 0.45, luminanceThreshold: 0.75 },
    },
  },
  high: {
    label: t('quality.label.high'),
    dpr: [1, 2],
    shadows: true,
    shadowMapSize: 2048,
    postProcessing: {
      enabled: true,
      multisampling: 4,
      bloom: { intensity: 0.6, luminanceThreshold: 0.62 },
      ao: {
        enabled: true,
        halfRes: true,
        radius: 8,
        intensity: 2.4,
        distanceFalloff: 1,
        denoiseRadius: 4,
        quality: 'medium',
      },
    },
  },
};

export const DEFAULT_QUALITY: QualityLevel = 'high';
