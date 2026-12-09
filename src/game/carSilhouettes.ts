export type GreenhouseType =
  | 'hatch'
  | 'sedan3box'
  | 'fastbackGT'
  | 'longHoodCabBack'
  | 'sloped911'
  | 'wedgeMidEngine'
  | 'hyperCanopy'
  | 'dtmCoupe';

export type FrontFasciaType =
  | 'gti_redbar'
  | 'fiat_rally'
  | 'mazda_rotary'
  | 'lexus_spindle'
  | 'supra_intercooler'
  | 'gtr_vmotion'
  | 'honda_beak'
  | 'audi_singleframe'
  | 'evo_nostrils'
  | 'subaru_scoop'
  | 'mustang_shark'
  | 'alfa_scudetto'
  | 'porsche_frog'
  | 'lambo_wedge'
  | 'corvette_spear'
  | 'viper_cross'
  | 'aston_slat'
  | 'merc_f1'
  | 'bmw_kidney'
  | 'ferrari_sduct'
  | 'mclaren_aero'
  | 'bugatti_horseshoe'
  | 'rimac_ev';

export type HeadlightType =
  | 'hatch_box'
  | 'rally_pods'
  | 'rotary_arc'
  | 'swoosh_l'
  | 'twin_pod'
  | 'jagged_gtr'
  | 'jewel_eye'
  | 'matrix_laser'
  | 'evo_slant'
  | 'subaru_rally'
  | 'tribar_muscle'
  | 'sleek_cat'
  | 'round_4point'
  | 'y_drl'
  | 'spear_blade'
  | 'viper_fang'
  | 'gt_teardrop'
  | 'twin_oval'
  | 'angel_eyes'
  | 'vertical_boomerang'
  | 'crescent_blade'
  | 'quad_eyes'
  | 'full_lightbar';

export type TaillightType =
  | 'full_bar'
  | 'quad_round_gtr'
  | 'twin_round_ferrari'
  | 'tribar_mustang'
  | 'y_lambo'
  | 'ribbon_mclaren'
  | 'blade_bugatti'
  | 'ev_bar_rimac'
  | 'c_aston'
  | 'vertical_hatch'
  | 'dual_blade';

export type ExhaustLayout =
  | 'quad_outer'
  | 'quad_center_high'
  | 'twin_center_gt3'
  | 'single_hex_center'
  | 'side_exit'
  | 'dual_jdm_cannon'
  | 'ev_diffuser';

export interface CarSilhouetteConfig {
  greenhouse: GreenhouseType;
  frontFascia: FrontFasciaType;
  headlights: HeadlightType;
  taillights: TaillightType;
  exhaust: ExhaustLayout;
  // Side-profile monocoque sculpting proportions (multipliers of halfL or exact meters Y)
  noseExtend: number; // ~0.97..1.07
  noseTipY: number; // 0.24..0.46
  hoodCrestY: number; // 0.48..0.72
  cowlZFrac: number; // windshield base Z fraction of halfL (-0.02..+0.44)
  cowlY: number; // 0.67..0.82
  roofPeakY: number; // 1.09..1.38
  roofFrontZFrac: number; // top of windshield Z fraction
  roofRearZFrac: number; // rear roof dropoff Z fraction
  rearGlassFootZFrac: number; // where rear glass meets deck
  haunchY: number; // rear fender shoulder height
  tailDeckY: number; // rear tail edge height
  tailExtend: number; // ~0.96..1.04
  fenderFlare: number; // extra outer width flare for fenders
  bodyBevel: number; // sleeker vs boxier bevel
  // Signature per-car architectural features
  hasAudiSideblade?: boolean;
  hasBugattiCLine?: boolean;
  hasDorsalFin?: boolean;
  hasFlyingButtresses?: boolean;
  hasMidEngineBay?: boolean;
  hasV12Louvers?: boolean;
  hasSubaruHoodScoop?: boolean;
  hasViperNacaScoop?: boolean;
  hasMustangPowerDome?: boolean;
  hasAstonSideStrakes?: boolean;
  hasSlrSideGills?: boolean;
  hasRoofSnorkel?: boolean;
  hasDoubleBubbleRoof?: boolean;
  hasVortexGenerators?: boolean;
  hasIntercoolerCore?: boolean;
  hasEVAeroDiscs?: boolean;
  noseBadgeZFrac: number;
  noseBadgeYOffset: number;
  noseBadgeTiltX: number;
}

export const CAR_SILHOUETTES: Record<string, CarSilhouetteConfig> = {
  // 1. Volkswagen Golf GTI — Upright boxy Euro Hot-Hatch
  golf_gti: {
    greenhouse: 'hatch',
    frontFascia: 'gti_redbar',
    headlights: 'hatch_box',
    taillights: 'dual_blade',
    exhaust: 'quad_outer',
    noseExtend: 0.99,
    noseTipY: 0.44,
    hoodCrestY: 0.72,
    cowlZFrac: 0.34,
    cowlY: 0.82,
    roofPeakY: 1.38,
    roofFrontZFrac: 0.06,
    roofRearZFrac: -0.76,
    rearGlassFootZFrac: -0.94,
    haunchY: 0.9,
    tailDeckY: 0.89,
    tailExtend: 0.98,
    fenderFlare: 0.02,
    bodyBevel: 0.06,
    noseBadgeZFrac: 0.98,
    noseBadgeYOffset: 0.04,
    noseBadgeTiltX: -1.15,
  },

  // 2. Fiat Punto Evo Abarth — Compact rounded stubby Euro Rally Hatch
  fiat_punto: {
    greenhouse: 'hatch',
    frontFascia: 'fiat_rally',
    headlights: 'rally_pods',
    taillights: 'vertical_hatch',
    exhaust: 'quad_outer',
    noseExtend: 0.97,
    noseTipY: 0.42,
    hoodCrestY: 0.69,
    cowlZFrac: 0.38,
    cowlY: 0.81,
    roofPeakY: 1.37,
    roofFrontZFrac: 0.08,
    roofRearZFrac: -0.72,
    rearGlassFootZFrac: -0.93,
    haunchY: 0.88,
    tailDeckY: 0.87,
    tailExtend: 0.97,
    fenderFlare: 0.03,
    bodyBevel: 0.09,
    noseBadgeZFrac: 0.96,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -1.08,
  },

  // 3. Mazda RX-8 Spirit R — Sculpted high-fender Rotary Sports Coupe
  mazda_rx8: {
    greenhouse: 'fastbackGT',
    frontFascia: 'mazda_rotary',
    headlights: 'rotary_arc',
    taillights: 'dual_blade',
    exhaust: 'dual_jdm_cannon',
    noseExtend: 1.01,
    noseTipY: 0.33,
    hoodCrestY: 0.62,
    cowlZFrac: 0.24,
    cowlY: 0.76,
    roofPeakY: 1.25,
    roofFrontZFrac: -0.02,
    roofRearZFrac: -0.46,
    rearGlassFootZFrac: -0.78,
    haunchY: 0.85,
    tailDeckY: 0.8,
    tailExtend: 0.99,
    fenderFlare: 0.045,
    bodyBevel: 0.085,
    noseBadgeZFrac: 0.98,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.78,
  },

  // 4. Lexus IS 300 F-Sport — Crisp Japanese Luxury 3-Box Sport Sedan
  lexus_is300: {
    greenhouse: 'sedan3box',
    frontFascia: 'lexus_spindle',
    headlights: 'swoosh_l',
    taillights: 'dual_blade',
    exhaust: 'quad_outer',
    noseExtend: 1.01,
    noseTipY: 0.36,
    hoodCrestY: 0.66,
    cowlZFrac: 0.28,
    cowlY: 0.79,
    roofPeakY: 1.32,
    roofFrontZFrac: 0.02,
    roofRearZFrac: -0.44,
    rearGlassFootZFrac: -0.64,
    haunchY: 0.85,
    tailDeckY: 0.83,
    tailExtend: 1.0,
    fenderFlare: 0.025,
    bodyBevel: 0.055,
    noseBadgeZFrac: 0.99,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -1.12,
  },

  // 5. Toyota Supra RZ Turbo — Iconic Long-Hood Bubble Fastback JDM Tuner
  toyota_supra: {
    greenhouse: 'fastbackGT',
    frontFascia: 'supra_intercooler',
    headlights: 'twin_pod',
    taillights: 'dual_blade',
    exhaust: 'dual_jdm_cannon',
    noseExtend: 1.03,
    noseTipY: 0.3,
    hoodCrestY: 0.59,
    cowlZFrac: 0.14,
    cowlY: 0.74,
    roofPeakY: 1.22,
    roofFrontZFrac: -0.1,
    roofRearZFrac: -0.46,
    rearGlassFootZFrac: -0.82,
    haunchY: 0.85,
    tailDeckY: 0.79,
    tailExtend: 1.0,
    fenderFlare: 0.06,
    bodyBevel: 0.09,
    hasIntercoolerCore: true,
    noseBadgeZFrac: 0.97,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.62,
  },

  // 6. Nissan GT-R R35 Nismo — Blocky Wide AWD Japanese Godzilla Supercar
  nissan_gtr: {
    greenhouse: 'dtmCoupe',
    frontFascia: 'gtr_vmotion',
    headlights: 'jagged_gtr',
    taillights: 'quad_round_gtr',
    exhaust: 'quad_outer',
    noseExtend: 1.02,
    noseTipY: 0.36,
    hoodCrestY: 0.67,
    cowlZFrac: 0.22,
    cowlY: 0.79,
    roofPeakY: 1.29,
    roofFrontZFrac: -0.02,
    roofRearZFrac: -0.48,
    rearGlassFootZFrac: -0.76,
    haunchY: 0.89,
    tailDeckY: 0.86,
    tailExtend: 1.0,
    fenderFlare: 0.055,
    bodyBevel: 0.045,
    hasIntercoolerCore: true,
    noseBadgeZFrac: 1.0,
    noseBadgeYOffset: 0.02,
    noseBadgeTiltX: -1.18,
  },

  // 7. Honda NSX Type S — Mid-Engine Japanese Exotic with Flying Buttresses
  honda_nsx: {
    greenhouse: 'wedgeMidEngine',
    frontFascia: 'honda_beak',
    headlights: 'jewel_eye',
    taillights: 'full_bar',
    exhaust: 'quad_outer',
    noseExtend: 1.04,
    noseTipY: 0.28,
    hoodCrestY: 0.55,
    cowlZFrac: 0.38,
    cowlY: 0.71,
    roofPeakY: 1.18,
    roofFrontZFrac: 0.06,
    roofRearZFrac: -0.3,
    rearGlassFootZFrac: -0.52,
    haunchY: 0.82,
    tailDeckY: 0.78,
    tailExtend: 1.01,
    fenderFlare: 0.045,
    bodyBevel: 0.06,
    hasFlyingButtresses: true,
    hasMidEngineBay: true,
    noseBadgeZFrac: 0.99,
    noseBadgeYOffset: 0.025,
    noseBadgeTiltX: -0.72,
  },

  // 8. Audi R8 V10 Performance — Mid-Engine German Exotic with Iconic Carbon Sideblade
  audi_r8: {
    greenhouse: 'wedgeMidEngine',
    frontFascia: 'audi_singleframe',
    headlights: 'matrix_laser',
    taillights: 'dual_blade',
    exhaust: 'quad_outer',
    noseExtend: 1.03,
    noseTipY: 0.29,
    hoodCrestY: 0.56,
    cowlZFrac: 0.38,
    cowlY: 0.72,
    roofPeakY: 1.18,
    roofFrontZFrac: 0.05,
    roofRearZFrac: -0.34,
    rearGlassFootZFrac: -0.64,
    haunchY: 0.83,
    tailDeckY: 0.8,
    tailExtend: 1.0,
    fenderFlare: 0.045,
    bodyBevel: 0.065,
    hasAudiSideblade: true,
    hasMidEngineBay: true,
    noseBadgeZFrac: 0.96,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.58,
  },

  // 9. Mitsubishi Lancer Evolution VIII — Boxy 3-Box JDM Rally Sedan
  evo_viii: {
    greenhouse: 'sedan3box',
    frontFascia: 'evo_nostrils',
    headlights: 'evo_slant',
    taillights: 'dual_blade',
    exhaust: 'dual_jdm_cannon',
    noseExtend: 1.0,
    noseTipY: 0.39,
    hoodCrestY: 0.7,
    cowlZFrac: 0.28,
    cowlY: 0.81,
    roofPeakY: 1.35,
    roofFrontZFrac: 0.02,
    roofRearZFrac: -0.46,
    rearGlassFootZFrac: -0.62,
    haunchY: 0.87,
    tailDeckY: 0.85,
    tailExtend: 0.99,
    fenderFlare: 0.055,
    bodyBevel: 0.04,
    hasIntercoolerCore: true,
    hasVortexGenerators: true,
    noseBadgeZFrac: 1.0,
    noseBadgeYOffset: 0.02,
    noseBadgeTiltX: -1.32,
  },

  // 10. Subaru Impreza WRX STI — Rally Wide-Sedan with Giant Top-Mount Hood Scoop
  impreza_sti: {
    greenhouse: 'sedan3box',
    frontFascia: 'subaru_scoop',
    headlights: 'subaru_rally',
    taillights: 'dual_blade',
    exhaust: 'quad_outer',
    noseExtend: 1.0,
    noseTipY: 0.4,
    hoodCrestY: 0.71,
    cowlZFrac: 0.29,
    cowlY: 0.81,
    roofPeakY: 1.36,
    roofFrontZFrac: 0.03,
    roofRearZFrac: -0.45,
    rearGlassFootZFrac: -0.63,
    haunchY: 0.87,
    tailDeckY: 0.85,
    tailExtend: 0.99,
    fenderFlare: 0.055,
    bodyBevel: 0.05,
    hasSubaruHoodScoop: true,
    hasIntercoolerCore: true,
    noseBadgeZFrac: 0.99,
    noseBadgeYOffset: 0.02,
    noseBadgeTiltX: -1.28,
  },

  // 11. Ford Mustang GT500 — Bold Squared American V8 Muscle GT
  mustang_gt: {
    greenhouse: 'fastbackGT',
    frontFascia: 'mustang_shark',
    headlights: 'tribar_muscle',
    taillights: 'tribar_mustang',
    exhaust: 'quad_outer',
    noseExtend: 1.02,
    noseTipY: 0.45,
    hoodCrestY: 0.74,
    cowlZFrac: 0.08,
    cowlY: 0.82,
    roofPeakY: 1.3,
    roofFrontZFrac: -0.12,
    roofRearZFrac: -0.48,
    rearGlassFootZFrac: -0.84,
    haunchY: 0.89,
    tailDeckY: 0.85,
    tailExtend: 1.0,
    fenderFlare: 0.05,
    bodyBevel: 0.045,
    hasMustangPowerDome: true,
    noseBadgeZFrac: 1.01,
    noseBadgeYOffset: 0.02,
    noseBadgeTiltX: -1.35,
  },

  // 12. Alfa Romeo Giulia GTAm — Italian Sculpted Touring Sedan with Scudetto V-Grille
  alfa_giulia: {
    greenhouse: 'sedan3box',
    frontFascia: 'alfa_scudetto',
    headlights: 'sleek_cat',
    taillights: 'dual_blade',
    exhaust: 'twin_center_gt3',
    noseExtend: 1.02,
    noseTipY: 0.35,
    hoodCrestY: 0.67,
    cowlZFrac: 0.22,
    cowlY: 0.79,
    roofPeakY: 1.31,
    roofFrontZFrac: -0.02,
    roofRearZFrac: -0.44,
    rearGlassFootZFrac: -0.66,
    haunchY: 0.86,
    tailDeckY: 0.83,
    tailExtend: 1.0,
    fenderFlare: 0.045,
    bodyBevel: 0.07,
    noseBadgeZFrac: 1.0,
    noseBadgeYOffset: 0.04,
    noseBadgeTiltX: -1.1,
  },

  // 13. Porsche 911 GT3 RS — Iconic Unbroken Sloped 911 Teardrop Fastback
  porsche_911: {
    greenhouse: 'sloped911',
    frontFascia: 'porsche_frog',
    headlights: 'round_4point',
    taillights: 'full_bar',
    exhaust: 'twin_center_gt3',
    noseExtend: 1.03,
    noseTipY: 0.27,
    hoodCrestY: 0.56,
    cowlZFrac: 0.34,
    cowlY: 0.74,
    roofPeakY: 1.21,
    roofFrontZFrac: 0.04,
    roofRearZFrac: -0.32,
    rearGlassFootZFrac: -0.88,
    haunchY: 0.86,
    tailDeckY: 0.79,
    tailExtend: 1.0,
    fenderFlare: 0.06,
    bodyBevel: 0.09,
    noseBadgeZFrac: 0.93,
    noseBadgeYOffset: 0.035,
    noseBadgeTiltX: -0.48,
  },

  // 14. Lamborghini Aventador SVJ — V12 Italian Stealth Wedge Hypercar
  gallardo: {
    greenhouse: 'wedgeMidEngine',
    frontFascia: 'lambo_wedge',
    headlights: 'y_drl',
    taillights: 'y_lambo',
    exhaust: 'quad_center_high',
    noseExtend: 1.07,
    noseTipY: 0.22,
    hoodCrestY: 0.49,
    cowlZFrac: 0.44,
    cowlY: 0.67,
    roofPeakY: 1.11,
    roofFrontZFrac: 0.06,
    roofRearZFrac: -0.28,
    rearGlassFootZFrac: -0.78,
    haunchY: 0.82,
    tailDeckY: 0.76,
    tailExtend: 1.03,
    fenderFlare: 0.065,
    bodyBevel: 0.035,
    hasV12Louvers: true,
    hasMidEngineBay: true,
    noseBadgeZFrac: 0.99,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.42,
  },

  // 15. Chevrolet Corvette Z06 — Long Spear-Nose American V8 Supercar
  corvette_c6: {
    greenhouse: 'fastbackGT',
    frontFascia: 'corvette_spear',
    headlights: 'spear_blade',
    taillights: 'quad_round_gtr',
    exhaust: 'quad_center_high',
    noseExtend: 1.05,
    noseTipY: 0.27,
    hoodCrestY: 0.58,
    cowlZFrac: 0.08,
    cowlY: 0.74,
    roofPeakY: 1.18,
    roofFrontZFrac: -0.14,
    roofRearZFrac: -0.44,
    rearGlassFootZFrac: -0.85,
    haunchY: 0.84,
    tailDeckY: 0.78,
    tailExtend: 1.01,
    fenderFlare: 0.055,
    bodyBevel: 0.075,
    noseBadgeZFrac: 0.98,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.5,
  },

  // 16. Dodge Viper ACR — Extreme Long-Hood Cab-Rearward V10 Track Beast
  viper_srt10: {
    greenhouse: 'longHoodCabBack',
    frontFascia: 'viper_cross',
    headlights: 'viper_fang',
    taillights: 'dual_blade',
    exhaust: 'side_exit',
    noseExtend: 1.05,
    noseTipY: 0.28,
    hoodCrestY: 0.62,
    cowlZFrac: -0.02,
    cowlY: 0.74,
    roofPeakY: 1.16,
    roofFrontZFrac: -0.22,
    roofRearZFrac: -0.52,
    rearGlassFootZFrac: -0.84,
    haunchY: 0.86,
    tailDeckY: 0.79,
    tailExtend: 1.01,
    fenderFlare: 0.07,
    bodyBevel: 0.08,
    hasViperNacaScoop: true,
    hasDoubleBubbleRoof: true,
    noseBadgeZFrac: 0.99,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.62,
  },

  // 17. Aston Martin DBS Superleggera — British Luxury Grand Tourer
  aston_db9: {
    greenhouse: 'fastbackGT',
    frontFascia: 'aston_slat',
    headlights: 'gt_teardrop',
    taillights: 'c_aston',
    exhaust: 'quad_outer',
    noseExtend: 1.03,
    noseTipY: 0.32,
    hoodCrestY: 0.63,
    cowlZFrac: 0.08,
    cowlY: 0.77,
    roofPeakY: 1.22,
    roofFrontZFrac: -0.12,
    roofRearZFrac: -0.46,
    rearGlassFootZFrac: -0.84,
    haunchY: 0.87,
    tailDeckY: 0.81,
    tailExtend: 1.01,
    fenderFlare: 0.045,
    bodyBevel: 0.085,
    hasAstonSideStrakes: true,
    noseBadgeZFrac: 0.98,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.62,
  },

  // 18. Mercedes-Benz SLR Stirling GT — Dramatic F1-Nose Long-Hood German Hyper-GT
  slr_mclaren: {
    greenhouse: 'longHoodCabBack',
    frontFascia: 'merc_f1',
    headlights: 'twin_oval',
    taillights: 'dual_blade',
    exhaust: 'side_exit',
    noseExtend: 1.07,
    noseTipY: 0.3,
    hoodCrestY: 0.63,
    cowlZFrac: -0.04,
    cowlY: 0.76,
    roofPeakY: 1.18,
    roofFrontZFrac: -0.24,
    roofRearZFrac: -0.56,
    rearGlassFootZFrac: -0.86,
    haunchY: 0.84,
    tailDeckY: 0.79,
    tailExtend: 1.0,
    fenderFlare: 0.045,
    bodyBevel: 0.08,
    hasSlrSideGills: true,
    noseBadgeZFrac: 1.04,
    noseBadgeYOffset: 0.02,
    noseBadgeTiltX: -1.12,
  },

  // 19. BMW M3 GTR — Iconic German Twin-Kidney Box-Fender Track Coupe
  bmw_m3_gtr: {
    greenhouse: 'dtmCoupe',
    frontFascia: 'bmw_kidney',
    headlights: 'angel_eyes',
    taillights: 'dual_blade',
    exhaust: 'side_exit',
    noseExtend: 1.01,
    noseTipY: 0.38,
    hoodCrestY: 0.68,
    cowlZFrac: 0.22,
    cowlY: 0.79,
    roofPeakY: 1.27,
    roofFrontZFrac: -0.02,
    roofRearZFrac: -0.44,
    rearGlassFootZFrac: -0.68,
    haunchY: 0.87,
    tailDeckY: 0.84,
    tailExtend: 1.0,
    fenderFlare: 0.07,
    bodyBevel: 0.045,
    noseBadgeZFrac: 0.96,
    noseBadgeYOffset: 0.035,
    noseBadgeTiltX: -0.58,
  },

  // 20. Ferrari 488 Pista — Mid-Engine Italian Exotic Supercar
  ferrari_488_pista: {
    greenhouse: 'wedgeMidEngine',
    frontFascia: 'ferrari_sduct',
    headlights: 'vertical_boomerang',
    taillights: 'twin_round_ferrari',
    exhaust: 'quad_outer',
    noseExtend: 1.05,
    noseTipY: 0.25,
    hoodCrestY: 0.52,
    cowlZFrac: 0.4,
    cowlY: 0.69,
    roofPeakY: 1.15,
    roofFrontZFrac: 0.06,
    roofRearZFrac: -0.26,
    rearGlassFootZFrac: -0.56,
    haunchY: 0.84,
    tailDeckY: 0.78,
    tailExtend: 1.02,
    fenderFlare: 0.055,
    bodyBevel: 0.08,
    hasFlyingButtresses: true,
    hasMidEngineBay: true,
    noseBadgeZFrac: 0.99,
    noseBadgeYOffset: 0.025,
    noseBadgeTiltX: -0.52,
  },

  // 21. McLaren P1 GTR — Organic Aero Hypercar with Roof Snorkel & Teardrop Canopy
  mclaren_p1_gtr: {
    greenhouse: 'hyperCanopy',
    frontFascia: 'mclaren_aero',
    headlights: 'crescent_blade',
    taillights: 'ribbon_mclaren',
    exhaust: 'single_hex_center',
    noseExtend: 1.06,
    noseTipY: 0.23,
    hoodCrestY: 0.5,
    cowlZFrac: 0.44,
    cowlY: 0.68,
    roofPeakY: 1.12,
    roofFrontZFrac: 0.08,
    roofRearZFrac: -0.28,
    rearGlassFootZFrac: -0.66,
    haunchY: 0.83,
    tailDeckY: 0.74,
    tailExtend: 1.03,
    fenderFlare: 0.06,
    bodyBevel: 0.095,
    hasRoofSnorkel: true,
    hasMidEngineBay: true,
    noseBadgeZFrac: 1.0,
    noseBadgeYOffset: 0.025,
    noseBadgeTiltX: -0.48,
  },

  // 22. Bugatti Chiron Pur Sport — W16 Grand Hypercar with Horseshoe Grille & C-Line Arch
  bugatti_chiron_pur: {
    greenhouse: 'hyperCanopy',
    frontFascia: 'bugatti_horseshoe',
    headlights: 'quad_eyes',
    taillights: 'blade_bugatti',
    exhaust: 'quad_center_high',
    noseExtend: 1.04,
    noseTipY: 0.28,
    hoodCrestY: 0.56,
    cowlZFrac: 0.36,
    cowlY: 0.72,
    roofPeakY: 1.15,
    roofFrontZFrac: 0.04,
    roofRearZFrac: -0.34,
    rearGlassFootZFrac: -0.78,
    haunchY: 0.87,
    tailDeckY: 0.81,
    tailExtend: 1.02,
    fenderFlare: 0.065,
    bodyBevel: 0.09,
    hasBugattiCLine: true,
    hasDorsalFin: true,
    hasMidEngineBay: true,
    noseBadgeZFrac: 1.02,
    noseBadgeYOffset: 0.025,
    noseBadgeTiltX: -1.15,
  },

  // 23. Rimac Nevera R — Futuristic Electric Track Hypercar (Closed Aero Nose, Fin Stabilizer, LED Light Bars)
  rimac_nevera_r: {
    greenhouse: 'hyperCanopy',
    frontFascia: 'rimac_ev',
    headlights: 'full_lightbar',
    taillights: 'ev_bar_rimac',
    exhaust: 'ev_diffuser',
    noseExtend: 1.07,
    noseTipY: 0.22,
    hoodCrestY: 0.48,
    cowlZFrac: 0.46,
    cowlY: 0.67,
    roofPeakY: 1.1,
    roofFrontZFrac: 0.08,
    roofRearZFrac: -0.32,
    rearGlassFootZFrac: -0.82,
    haunchY: 0.81,
    tailDeckY: 0.74,
    tailExtend: 1.04,
    fenderFlare: 0.06,
    bodyBevel: 0.07,
    hasDorsalFin: true,
    hasEVAeroDiscs: true,
    noseBadgeZFrac: 1.0,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.4,
  },

  // 24. Mitsubishi Eclipse GT — Sleek Fastback JDM Sport Coupe
  eclipse_gt: {
    greenhouse: 'fastbackGT',
    frontFascia: 'evo_nostrils',
    headlights: 'evo_slant',
    taillights: 'full_bar',
    exhaust: 'dual_jdm_cannon',
    noseExtend: 1.03,
    noseTipY: 0.29,
    hoodCrestY: 0.56,
    cowlZFrac: 0.32,
    cowlY: 0.72,
    roofPeakY: 1.19,
    roofFrontZFrac: 0.05,
    roofRearZFrac: -0.34,
    rearGlassFootZFrac: -0.84,
    haunchY: 0.84,
    tailDeckY: 0.79,
    tailExtend: 1.01,
    fenderFlare: 0.048,
    bodyBevel: 0.08,
    hasIntercoolerCore: true,
    noseBadgeZFrac: 1.01,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.45,
  },

  // 25. Porsche Cayman S — Mid-Engine Sloped German Coupe
  cayman_s: {
    greenhouse: 'sloped911',
    frontFascia: 'porsche_frog',
    headlights: 'round_4point',
    taillights: 'full_bar',
    exhaust: 'twin_center_gt3',
    noseExtend: 1.03,
    noseTipY: 0.27,
    hoodCrestY: 0.54,
    cowlZFrac: 0.35,
    cowlY: 0.7,
    roofPeakY: 1.17,
    roofFrontZFrac: 0.04,
    roofRearZFrac: -0.32,
    rearGlassFootZFrac: -0.82,
    haunchY: 0.85,
    tailDeckY: 0.78,
    tailExtend: 1.0,
    fenderFlare: 0.052,
    bodyBevel: 0.085,
    hasMidEngineBay: true,
    noseBadgeZFrac: 1.0,
    noseBadgeYOffset: 0.03,
    noseBadgeTiltX: -0.42,
  },

  // 26. Mercedes-Benz CLK 500 — V8 German Grand Touring Coupe
  clk_500: {
    greenhouse: 'dtmCoupe',
    frontFascia: 'merc_f1',
    headlights: 'twin_oval',
    taillights: 'dual_blade',
    exhaust: 'quad_outer',
    noseExtend: 1.01,
    noseTipY: 0.31,
    hoodCrestY: 0.62,
    cowlZFrac: 0.24,
    cowlY: 0.76,
    roofPeakY: 1.24,
    roofFrontZFrac: 0.02,
    roofRearZFrac: -0.36,
    rearGlassFootZFrac: -0.74,
    haunchY: 0.86,
    tailDeckY: 0.82,
    tailExtend: 1.0,
    fenderFlare: 0.045,
    bodyBevel: 0.075,
    hasSlrSideGills: true,
    noseBadgeZFrac: 1.01,
    noseBadgeYOffset: 0.04,
    noseBadgeTiltX: -0.5,
  },
};

export function getCarSilhouette(specId: string): CarSilhouetteConfig {
  return CAR_SILHOUETTES[specId] ?? CAR_SILHOUETTES.bmw_m3_gtr;
}
