"""Builds assets/sfx/*.mp3: short game effects edited and layered from the Sonniss GDC 2020 bundle.

    node tools/sfx-dump.mjs WORK/synth                         (the old synthesized effects, as loudness targets)
    python tools/make-sfx.py --lib "D:/.../Sonniss GDC 2020" --work WORK [name ...]

The library is only ever read (straight out of its zip files; chosen sources are cached in WORK/src).
Every effect below is a list of layers. In a layer, `src` is part of a file name in the bundle, or
'synth:name' for a synthesized effect of this game. Levels are relative: each layer is first brought to the
same loudness. The finished effect is matched to the loudness of the synthesized one it replaces.
The recordings are NOT covered by this project's MIT licence: see assets/sfx/NOTICE.md.
"""
import argparse, glob, json, os, subprocess, zipfile
from fractions import Fraction

import numpy as np
import soundfile as sf
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', 'sfx')
LOOP_PAD = 0.1  # seconds of the loop repeated before and after it, so decoder delay never makes a gap


def L(src, a=0.0, d=None, at=0.0, g=0.0, rate=1.0, hp=0, lp=0, fi=0.002, fo=0.05, pan=0.0, rev=False):
    """src file, start, length (source seconds), position, gain dB, playback rate, filters, fades, pan."""
    return dict(src=src, a=a, d=d, at=at, g=g, rate=rate, hp=hp, lp=lp, fi=fi, fo=fo, pan=pan, rev=rev)


def T(f0, f1, dur, at=0.0, g=0.0, speed=16.0, decay=9.0):
    """A falling sine thump for weight."""
    return dict(tone=(f0, f1, dur, speed, decay), at=at, g=g, pan=0.0)


# --- sources that are used more than once
BARK = 'Dog_German Short-Haired Pointer_Bark and Whimper_Fienup_001'
GROWL = 'Dog_Shih Tzu_Growl_Fienup_002'
MEOW1, MEOW2 = 'animals cat blue meow 14', 'animals cat Fiona 31 meow'
DINO, SNARL = 'Dinosaur Growl 3', 'Creature Snarl 2'
BOOM, DEEP = 'BC0271_explosion_outdoors_large_005', 'DeepExplosion02'
BRICK1, BRICK2 = 'PM_SB_DESIGNED_IMPACT_116', 'PM_SB_DESIGNED_IMPACT_48'
BRICK3, BRICK4 = 'PM_SB_SOURCE_16', 'PM_SB_SOURCE_61'
ROCK1, ROCK2, ROCK3 = 'PM_RI_Designed_19', 'PM_RI_Designed_7', 'PM_RI_Source_92'
DUST, FALL = 'Tatak_ROCKS_Falling Heavy Dusty', 'BC0271_debris_falling_rock_dust_002'
GLASS, TV = 'PM_BBI_Bullet_Impact_Glass_1', 'PaverTV,side'
CHASSIS, CAR = 'Car_Destruction_Chassis_Impact_t36', 'Car_Destruction_Designed_t44'
THUNDER = 'ambient thunder clap distant with rain'
THUD, DEEPPUNCH, HEAVYPUNCH = 'IMPACT_LOW_THUD_10', 'PM_LB_DESIGNED_PUNCH_SIMPLE_CLEAN_DEEP_48', 'PUNCH_PERCUSSIVE_HEAVY_06'
SMACK, LIGHT, EPIC = 'PM_LB_SOURCE_PUNCH_SMACK_LETTUCE', 'PUNCH_DESIGNED_LIGHT_78', 'IMPACT DARK Epic Punch_01'
METAL1, METAL2, METAL3 = 'BC0258_cinematic_metal_impact_052', 'IMPACT METAL Short Slam_03', 'IMPACT METAL Scratchy Short Punch_03'
SPLASH1, SPLASH2, SPLASH3 = 'BC0256_water_splash_008', 'Magic_Spells_Impact_Water_Low23', 'BC0256_water_splash_distant_007'


def woof(t, at, rate, g=0.0, d=0.24):
    """One real bark, slowed to giant size, with the same bark less slowed on top so it stays bright and happy."""
    return [L(BARK, t, d, at, g, rate, hp=60, fo=0.09), L(BARK, t, d, at, g - 7, min(1.0, rate * 1.5), hp=900, fo=0.05)]


# name -> [variants]. ch: 1 or 2 channels, kb: mp3 bitrate, len: seconds, room: (wet, seconds), out: end fade,
# mix: dB correction found by comparing old and new through the game's limiter (test/sfx-compare.mjs),
# hp: low cut of the mix, shape: [(second, gain)] envelope of the finished effect, cap: the most gain (dB) into the limiter. Where the cap is reached the effect stays a
# little quieter than the synthesized one: matching it exactly would crush a real recording into fuzz.
E = {
    'punch': dict(ch=1, len=0.36, hp=60, cap=12, room=(0.1, 0.22), v=[
        [L(DEEPPUNCH, 0.215, 0.24, hp=110), L(HEAVYPUNCH, 0.006, 0.17, g=-2, hp=120), L(SMACK, 0.062, 0.3, g=-4, rate=0.55, hp=150, fo=0.2), L('synth:punch', g=-1)],
        [L(SMACK, 0.062, 0.25, hp=120), L(LIGHT, 0.05, 0.13, g=-1, hp=120), L(DEEPPUNCH, 0.225, 0.22, g=-4, rate=0.6, hp=150, fo=0.15), L('synth:punch', g=-1, rate=0.9)],
        [L(HEAVYPUNCH, 0.006, 0.17, rate=0.8, hp=110), L(DEEPPUNCH, 0.215, 0.24, g=-3, rate=1.1, hp=120), L(ROCK3, 0.012, 0.2, g=-7, hp=200, fo=0.12), L('synth:punch', g=-1, rate=1.12)],
        [L(LIGHT, 0.05, 0.13, rate=0.7, hp=110), L(SMACK, 0.062, 0.25, g=-2, rate=0.8, hp=120), L(HEAVYPUNCH, 0.006, 0.17, g=-4, rate=1.2, hp=150), L('synth:punch', g=-1, rate=0.95)]]),
    'heavy': dict(mix=-1, ch=1, len=0.85, hp=45, room=(0.1, 0.35), v=[
        [L(EPIC, 0.47, 0.9, g=0), L(DEEPPUNCH, 0.215, 0.24, g=-1, rate=0.8), L(ROCK1, 0.012, 0.8, g=-9), T(170, 46, 0.6, g=-3, decay=7)],
        [L(HEAVYPUNCH, 0.006, 0.17, rate=0.62), L(SMACK, 0.062, 0.3, g=-2, rate=0.7), L(BRICK3, 0.015, 0.23, g=-2, fo=0.08), L(BRICK4, 0.03, 0.8, 0.05, g=-9, fo=0.4), L('synth:heavy', g=-4), T(180, 48, 0.6, g=-5, decay=7)],
        [L(METAL1, 0.0, 0.9, g=-3), L(DEEPPUNCH, 0.215, 0.24, rate=0.7), L(LIGHT, 0.05, 0.13, g=-2, rate=0.6), T(160, 44, 0.6, g=-3, decay=7)]]),
    'whoosh': dict(mix=1.2, ch=1, len=0.42, v=[
        [L('WHOOSH AIR Steady Smooth_02', 0.42, 0.5, rate=1.25, fi=0.06, fo=0.15), L('Whoosh_Fast_02', 0.1, 0.5, g=-8, rate=1.3, hp=120, fi=0.05, fo=0.2)],
        [L('PARTICLES_WHOOSH_Arrow 01', 0.2, 0.42, fi=0.06, fo=0.15, lp=7000), L('WHOOSH AIR Steady Smooth_02', 0.4, 0.5, g=-3, rate=1.1, fi=0.08, fo=0.2)],
        [L('Whoosh_Fast_02', 0.08, 0.6, rate=1.45, hp=150, fi=0.05, fo=0.2), L('PARTICLES_WHOOSH_Arrow 01', 0.24, 0.3, g=-8, fi=0.05, fo=0.12, lp=6000)]]),
    'block': dict(mix=-4.5, ch=1, len=0.4, v=[
        [L(METAL2, 0.135, 0.42, fo=0.2, hp=90), L(LIGHT, 0.05, 0.13, g=-4)],
        [L(METAL3, 0.165, 0.42, fo=0.2, hp=90), L(HEAVYPUNCH, 0.006, 0.17, g=-5)]]),
    'grab': dict(mix=-1.5, ch=1, len=0.36, v=[[L('PM_LB_DESIGNED_GRAB_BLOCK_THROW_7', 0.29, 0.32, fo=0.12), L('CLOTHING_MATERIAL_MOVEMENT_08', 0.05, 0.25, g=-5, rate=0.8)]]),
    'throw': dict(ch=1, len=0.72, v=[[L('TRANSITION Whoosh Big Subtle Tonal', 1.62, 0.75, fi=0.12, fo=0.3), L('JW4-WS_Friction-Organic_MS_057', 0.85, 0.7, g=-5, rate=1.05, fi=0.15, fo=0.3)]]),
    'jump': dict(mix=-1.5, ch=1, len=0.4, v=[[L('BC0272_creature_attack_whoosh_impact_003', 0.12, 0.22, g=-2, fi=0.004, fo=0.12), L('WHOOSH AIR Steady Smooth_02', 0.5, 0.48, rate=1.35, fi=0.02, fo=0.2), L(THUD, 0, 0.17, g=-4)]]),
    'land': dict(mix=-2, ch=1, len=0.8, v=[
        [L(BRICK3, 0.015, 0.23, fo=0.08), L(BRICK4, 0.03, 0.8, 0.04, g=-7, fo=0.4), L(THUD, 0, 0.17, g=0, rate=0.75), L(THUNDER, 0.6, 0.8, g=-8, lp=300, fi=0.01, fo=0.4), T(140, 40, 0.5, g=-2, decay=8)],
        [L(ROCK2, 0.0, 0.32, fo=0.12), L(ROCK1, 0.012, 0.8, 0.03, g=-6, fo=0.4), L('BC0269_creature_wood_footstep_medium_004', 0, 0.7, g=-2, rate=0.8, fo=0.3), T(130, 40, 0.5, g=-2, decay=8)]]),
    'step': dict(mix=-3, ch=1, len=0.4, v=[
        [L('BC0272_creature_footstep_damp_015', 0.1, 0.45, rate=0.9, fo=0.2), L(THUD, 0, 0.17, g=0, rate=0.8)],
        [L('BC0269_creature_wood_footstep_medium_004', 0, 0.42, fo=0.2), L(THUD, 0, 0.17, g=-1, rate=0.9), L(ROCK3, 0.012, 0.3, g=-10)],
        [L(ROCK3, 0.012, 0.45, rate=0.85, g=-3, fo=0.2), L(THUD, 0, 0.17, g=0, rate=0.75), L('BC0264_snow_footsteps_walk_deep_008', 0.1, 0.4, g=-5, fo=0.2)],
        [L(BRICK3, 0.015, 0.22, rate=0.8, g=-4, fo=0.1), L('BC0272_creature_footstep_damp_015', 0.1, 0.4, g=-2, rate=1.1, fo=0.2), L(THUD, 0, 0.17, rate=0.85)]]),

    # Danzig: a spit, one enormous real meow and a hiss.
    'roar_danzig': dict(ch=1, kb=96, len=3.1, room=(0.22, 0.9), v=[[
        L(SNARL, 0.16, 0.16, 0, -7, 1.0, hp=1500, fo=0.08),
        L(MEOW1, 0.3, 0.85, 0.07, 0, 0.44, hp=90, fi=0.02, fo=0.3), L(MEOW1, 0.3, 0.85, 0.09, -7, 0.62, hp=700, fi=0.02, fo=0.3),
        L(MEOW2, 0.0, 0.82, 0.12, -5, 0.46, hp=100, fi=0.05, fo=0.4),
        L(DINO, 0.35, 2.3, 0.1, -8, 1.1, hp=50, fi=0.2, fo=0.6), L(SNARL, 0.2, 1.0, 1.85, -9, 0.95, hp=1200, fi=0.03, fo=0.5)]]),
    # Kitty: "wah-TAAH" with a spit.
    'roar_kitty': dict(ch=1, kb=96, len=1.75, room=(0.18, 0.6), v=[[
        L(MEOW2, 0.0, 0.3, 0, -2, 0.95, hp=200, fo=0.08), L(MEOW2, 0.0, 0.8, 0.24, 0, 0.8, hp=180, fo=0.3), L(MEOW1, 0.34, 0.7, 0.25, -4, 0.85, hp=180, fi=0.01, fo=0.3),
        L(DINO, 0.5, 0.8, 0.26, -13, 1.6, hp=80, fi=0.05, fo=0.3), L(SNARL, 0.2, 0.45, 0.95, -7, 1.15, hp=1500, fi=0.01, fo=0.25)]]),
    # Pumpkin: two huge puppy woofs and the happy little "arf".
    'roar_pumpkin': dict(ch=1, kb=96, len=1.8, room=(0.17, 0.6), v=[[
        *woof(10.35, 0, 0.44), *woof(29.0, 0.46, 0.48), *woof(14.06, 0.98, 0.78, -4, 0.2),
        T(150, 70, 0.3, 0, -11), T(160, 74, 0.3, 0.46, -11), L('synth:roar_pumpkin', 0.0, 1.45, 0, -13, 1.0, fo=0.2)]]),
    # Atreyu: three snappy small barks and the synthesized "aroo".
    'roar_atreyu': dict(ch=1, kb=96, len=1.6, room=(0.15, 0.45), v=[[
        *woof(12.04, 0, 0.8), *woof(15.23, 0.2, 0.86, 0, 0.18), *woof(16.26, 0.39, 0.92, 0, 0.18),
        L('synth:roar_atreyu', 0.6, 0.95, 0.6, -3, 1.0, fi=0.01, fo=0.25)]]),
    # Shiloh: one friendly woof, a play-growl and the synthesized "a-woo-woo".
    'roar_shiloh': dict(mix=-1.5, ch=1, kb=96, len=2.0, room=(0.17, 0.6), v=[[
        *woof(28.64, 0, 0.5), T(170, 80, 0.25, 0, -11), L('synth:roar_shiloh', 0.4, 1.6, 0.42, -2, 1.0, fi=0.01, fo=0.4),
        L(GROWL, 2.05, 1.0, 0.42, -11, 0.85, hp=80, lp=3000, fi=0.05, fo=0.3)]]),
    # Kyla: three bouncing Lab barks, each higher than the last.
    'roar_kyla': dict(ch=1, kb=96, len=1.55, room=(0.16, 0.55), v=[[
        *woof(29.47, 0, 0.5), *woof(28.64, 0.33, 0.57), *woof(19.48, 0.63, 0.65), T(170, 80, 0.25, 0, -12), T(190, 90, 0.22, 0.33, -12)]]),
    # Tahoe Tessie: a red deer bellow slowed to lake-monster size, whale song, water.
    'roar_tessie': dict(ch=1, kb=96, len=3.1, room=(0.26, 1.0), v=[[
        L('104 Red deer_autumn_Roaring 1', 19.0, 1.3, 0, 0, 0.55, hp=45, fi=0.05, fo=0.6), L('Seals_08', 0.12, 0.68, 0.45, -7, 0.36, hp=120, fi=0.1, fo=0.4),
        L('synth:roar_tessie', 0, 2.6, 0, -8, 1.0, fo=0.4), L('BC0272_creature_texture_water_movement_large_animal_009', 0.1, 2.4, 0.05, -8, 0.95, fo=0.5),
        L('LIQUID BUBBLE Sequence, Medium Force, 04', 0.2, 2.2, 0.2, -11, 0.8, fi=0.1, fo=0.4), L(SPLASH2, 0, 1.2, 1.8, -9, 1.0, fo=0.6)]]),
    # Clawdius: shell cracks, an insect screech, froth.
    'roar_clawdius': dict(ch=1, kb=96, len=2.1, room=(0.15, 0.5), v=[[
        L('BC0263_creature_crab_organic_texture_attack_impact_009', 0, 0.45, 0, -3, 1.0), L('BC0263_creature_crab_organic_texture_carapace_crack_squishy_003', 0, 0.4, 0.2, -2, 1.1),
        L('MR - Insect Creature Attack VO 02', 0, 0.62, 0.36, 0, 0.68, fo=0.15), L('Screeching Monster 2-1', 0.05, 0.9, 0.36, -4, 0.95, fo=0.3),
        L('synth:roar_clawdius', 0, 1.8, 0, -8, 1.0, fo=0.2), L('LIQUID BUBBLE Sequence, Medium Force, 04', 0.4, 1.8, 0.15, -11, 1.7, fi=0.1, fo=0.3),
        L('BC0263_creature_crab_organic_texture_carapace_crack_squishy_003', 0, 0.45, 1.42, 0, 0.85)]]),
    # Mount Rose Yeti: chest beats, a huge bellow, icy breath.
    'roar_yeti': dict(mix=-1, ch=1, kb=96, len=3.1, room=(0.24, 0.9), v=[[
        *[L(THUD, 0, 0.17, t, -3, 0.9) for t in (0, 0.13, 0.25, 0.36)], *[L(LIGHT, 0.05, 0.12, t, -9, 0.6) for t in (0, 0.13, 0.25, 0.36)],
        L('BEAST 01 Attack 08', 0.1, 1.0, 0.46, 0, 0.62, fo=0.4), L('Camel A, Grunt, Groan, Roar x13.wav 12', 0.02, 1.4, 0.5, -5, 0.72, fo=0.5, hp=60),
        L(DINO, 0.3, 2.0, 0.5, -5, 0.95, fi=0.05, fo=0.6), L('Magic_Spells_CastLong_Frost03', 0.05, 1.6, 1.75, -10, 1.0, hp=700, fi=0.2, fo=0.7)]]),
    # Suck-O-Tron: servos, a motor spinning up, a mechanical horn.
    'roar_sucktron': dict(ch=1, kb=96, len=2.5, room=(0.14, 0.5), v=[[
        L('PM_FSSF2_EXOSKELETON_11_SERVO', 0.1, 0.55, 0, -4, 1.3), L('Broken_Robot_Servo_Short_Falling_Pitch_02', 0.07, 0.6, 0.12, -6, 1.2),
        L('Electric_Mower_Engine_Isolated', 0.17, 2.0, 0.05, -5, 1.05, fo=0.5), L('Mechanimal_096', 0.1, 1.4, 0.42, 0, 1.0, fo=0.3), L('Mechanimal_022', 0.05, 1.4, 0.44, -8, 0.7, fo=0.3),
        L('synth:roar_sucktron', 0, 2.1, 0, -4, 1.0, fo=0.3), L('PowerDown_DDM19', 0, 0.6, 1.75, -11, 0.7, fo=0.3)]]),
    # Mega Bark: one colossal bark on a shock wave.
    'sonic': dict(ch=1, kb=96, len=1.4, room=(0.18, 0.6), v=[[
        *woof(28.98, 0, 0.36), L('Magic_Explosion_Short19', 0, 1.0, 0.02, -4, 0.9, fo=0.5), T(190, 36, 0.9, 0.02, -4, 8, 4.5), L('Magic_Spells_Impact_Air24', 0.01, 1.1, 0.04, -9, 1.0, fo=0.6)]]),

    'beam_start': dict(ch=1, len=1.0, room=(0.1, 0.3), v=[[
        L('Electric_Energy_Ambient_Warble_Powerup_03', 1.4, 0.42, 0, -5, 1.15, fi=0.03, fo=0.04), L('Big Blast 4', 0.255, 0.9, 0.34, 0, 1.0, fo=0.4),
        L('Magic_Spells_CastShort_Electricity_General08', 0.05, 0.9, 0.1, -5, 1.0, fo=0.4), T(200, 45, 0.45, 0.34, -5)]]),
    'beam_loop': dict(ch=1, loop=2.0, xf=0.3, v=[[L('Magic_Bonus_ElectricityLoop33', 2.0, 2.4), L('Electric_Arc_Deep_Bass_Seamless_Loop_02', 4.2, 2.4, g=-2, hp=50), L('synth:beam_loop', g=-7)]]),
    'projectile': dict(ch=1, len=0.5, v=[
        [L('CANNON Plasma Shot Tonal High 10', 0.015, 0.7, rate=1.35, fo=0.25), L('PM_LB_DESIGNED_GRAB_BLOCK_THROW_7', 0.29, 0.3, g=-4)],
        [L('CANNON Plasma Shot Tonal High 10', 0.015, 0.6, rate=1.15, fo=0.25), L('Whoosh_Fast_02', 0.12, 0.45, g=-4, rate=1.2, hp=150, fi=0.01, fo=0.2)]]),
    'vacuum_loop': dict(ch=1, loop=2.0, xf=0.35, v=[[L('Electric_Mower_Engine_Isolated', 1.9, 2.45), L('synth:vacuum_loop', g=-6)]]),
    'charge': dict(ch=1, len=1.4, out=0.05, v=[[L('Electric_Energy_Ambient_Warble_Powerup_03', 0.55, 1.28, 0, 0, 0.95, fi=0.1, fo=0.05), L('Riser_16', 0.5, 1.24, 0.1, -3, 1.0, fi=0.2, fo=0.06), L('synth:charge', 0, 1.35, 0, -8, 1.0, fo=0.05)]]),

    'crumble': dict(mix=-2, ch=1, len=1.05, v=[
        [L(BRICK2, 0, 1.2, fo=0.5), L(THUD, 0, 0.17, g=-2, rate=0.8), T(120, 40, 0.4, g=-5)],
        [L(BRICK4, 0.015, 1.0, fo=0.4), L(ROCK1, 0.012, 0.9, g=-4, fo=0.4), T(115, 42, 0.4, g=-4)],
        [L(BRICK1, 0, 1.2, fo=0.5), L(GLASS, 0.16, 0.8, 0.03, g=-8, fo=0.4), L(THUD, 0, 0.17, g=-2, rate=0.75)],
        [L(ROCK2, 0, 1.0, fo=0.4), L(FALL, 0.4, 1.0, 0.05, g=-5, fo=0.5), T(120, 42, 0.4, g=-5)],
        [L(BRICK3, 0.015, 0.85, fo=0.3), L('metal_clutter_10', 0.07, 0.6, 0.06, g=-9, rate=0.7, fo=0.3), L('BC0269_creature_wood_attack_impact_dust_006', 0.02, 1.0, g=-4, fo=0.4)]]),
    'collapse': dict(ch=2, hp=42, shape=[(0, 1), (0.9, 1), (2.0, 0.5), (3.5, 0.22)], cap=13, kb=144, len=3.5, v=[
        [L(BOOM, 0, 2.4, g=-2, rate=0.9, fo=1.2), L(BRICK1, 0, 2.2, 0, 0, 0.85, pan=-0.3), L(BRICK2, 0, 1.6, 0.42, -2, 0.75, pan=0.4), L(DUST, 1.0, 3.2, 0.25, -5, fi=0.4, fo=1.2),
         L('BC0269_creature_wood_texture_crack_heavy_rumble_006', 0.4, 2.8, 0.15, -3, 0.9, fo=1.0), L(GLASS, 0.16, 1.0, 0.12, -9, 0.9, pan=0.5), L(TV, 0.1, 1.2, 0.95, -9, 0.8, pan=-0.5),
         L(THUNDER, 0.6, 3.2, 0, -8, lp=260, fo=1.4), L('synth:collapse', g=-6, fo=1.0), T(110, 32, 0.6, 0.83, -9)],
        [L(DEEP, 0, 2.6, g=-3, fo=1.2), L(BRICK2, 0, 1.8, 0, 0, 0.8, pan=0.3), L(ROCK2, 0, 1.3, 0.38, -2, 0.7, pan=-0.4), L(BRICK1, 0, 2.4, 0.8, -4, 0.8, pan=0.2),
         L('EFX INT Metal Drag Slide Fast In Smash 02 A', 1.1, 1.8, 0.2, -10, 0.6, fo=0.8, pan=-0.3), L(DUST, 1.6, 3.0, 0.4, -6, fi=0.4, fo=1.3), L(TV, 0.1, 1.2, 0.3, -9, 0.85, pan=0.5),
         L(THUNDER, 1.6, 3.2, 0, -8, lp=260, fo=1.4), L('synth:collapse', g=-6, rate=0.93, fo=1.0), T(100, 32, 0.6, 1.15, -9)],
        [L(CAR, 27.45, 3.4, 0, -4, 0.9, fo=1.3), L(BRICK1, 0, 2.4, 0.05, 0, 0.7, pan=0.25), L(BRICK4, 0.015, 1.2, 0.6, -3, 0.65, pan=-0.45), L(FALL, 0.1, 2.3, 0.9, -5, 0.85, fo=0.8),
         L(BOOM, 0, 2.6, 0, -3, 0.75, fo=1.4), L(GLASS, 0.16, 1.0, 0.5, -10, 0.8, pan=-0.5), L(THUNDER, 2.4, 3.2, 0, -8, lp=260, fo=1.4), L('synth:collapse', g=-6, rate=1.06, fo=1.0)]]),
    'explosion': dict(mix=-1, ch=2, kb=144, len=2.0, v=[
        [L(BOOM, 0, 2.0, fo=1.0), L(DEEP, 0, 1.6, g=-3, fo=0.8), L(FALL, 0.3, 1.5, 0.35, -11, fo=0.7, pan=0.4), T(170, 36, 0.9, 0, -5, 9, 4.5)],
        [L(DEEP, 0, 1.8, rate=1.05, fo=0.9), L('BC0271_tank_artillery_cannon_shot_012', 0, 1.9, g=-2, rate=0.85, fo=0.9), L(BRICK2, 0.1, 1.4, 0.15, -12, pan=-0.4), T(180, 38, 0.9, 0, -5, 9, 4.5)],
        [L('BigExplosion02', 0, 1.9, g=-1, fo=1.0), L(BOOM, 0, 1.6, g=-1, rate=1.2, fo=0.8), L('Magic_Explosion_Short19', 0, 1.0, g=-6, rate=0.9), T(165, 36, 0.9, 0, -5, 9, 4.5)]]),
    'glass': dict(mix=-3, ch=1, len=1.05, v=[
        [L(GLASS, 0.155, 1.1, fo=0.4, hp=150), L('Lyd_SFX_3_Glass_3', 2.15, 0.7, 0.2, -9, fo=0.3)],
        [L(TV, 0.1, 1.1, fo=0.4, hp=300), L(GLASS, 0.155, 0.9, 0.03, -4, 0.85, fo=0.4, hp=200)]]),
    'splash': dict(mix=-2, ch=1, len=1.4, v=[
        [L(SPLASH1, 0, 1.5, fo=0.6), L(SPLASH2, 0, 1.3, g=-2, fo=0.6), T(140, 50, 0.35, g=-8, decay=11)],
        [L(SPLASH3, 0, 1.4, fo=0.6), L(SPLASH1, 0.85, 1.0, 0, -4, 0.9, fo=0.5), L(SPLASH2, 0, 1.0, g=-5, rate=0.85, fo=0.5), T(130, 48, 0.35, g=-8, decay=11)]]),

    'tank_fire': dict(mix=-1, ch=1, len=1.35, v=[
        [L('BC0271_tank_artillery_cannon_shot_012', 0, 1.4, fo=0.7), L(METAL2, 0.135, 0.4, 0.02, -13), T(190, 46, 0.6, g=-5, decay=7)],
        [L('BC0271_tank_artillery_cannon_shot_012', 0, 1.3, rate=1.12, fo=0.6), L(DEEP, 0, 1.2, g=-5, rate=1.2, fo=0.6), T(200, 48, 0.6, g=-5, decay=7)]]),
    'heli_loop': dict(ch=1, kb=64, loop=0.0771 * 26, xf=0.25, v=[[L('Bell_206_t5_Ext_Idle_Take_Off', 240.0, 2.4, hp=45)]]),
    'missile': dict(ch=1, len=1.25, v=[[L('BC0261_mountain_dweller_texture_fire_whoosh_003', 0.2, 1.35, 0, 0, 1.1, hp=60, fi=0.01, fo=0.6), L('PARTICLES_WHOOSH_Arrow 01', 0.24, 0.6, 0, -4, 0.8, fi=0.01, fo=0.3),
                                        L('Air_Speeder_Startup_02', 3.6, 1.5, 0, -7, 1.3, hp=300, fi=0.05, fo=0.5)]]),

    'ko': dict(ch=2, kb=144, len=3.0, room=(0.18, 1.1), v=[[
        L(EPIC, 0.47, 2.4, fo=1.2), L(BOOM, 0, 2.2, g=-5, fo=1.2), L(HEAVYPUNCH, 0.006, 0.17, g=0, rate=0.55), L('PotGong,strike', 0.01, 1.7, 0, -5, 0.5, fo=1.6),
        L('Sub Drop 2', 0.1, 2.4, 0, -9, fo=1.0), L('synth:ko', 0, 2.8, 0, -7, fo=1.0)]]),
    'rage': dict(ch=1, kb=96, len=2.0, room=(0.16, 0.6), v=[[
        L('Electric_Energy_Ambient_Warble_Powerup_03', 0.9, 0.92, 0, -4, 1.18, fi=0.05, fo=0.04), L(DINO, 0.3, 1.6, 0.05, -5, 1.2, fi=0.1, fo=0.5),
        L(THUNDER, 0.46, 1.3, 0.75, -1, 1.1, fo=0.7), L('Magic_Spells_Impact_Electricity25', 0.0, 1.2, 0.75, -4, 1.0, fo=0.6), L('synth:rage', 0, 1.8, 0, -4, fo=0.4)]]),
    'squeak': dict(ch=1, len=0.36, v=[
        [L('TOYS Squeaky Chicken, Noise, One Long Squeal, High 07', 0.425, 0.16, 0, 0, 1.15, fo=0.03), L('TOYS Squeaky Chicken, Noise, One Long Squeal, High 07', 0.95, 0.2, 0.17, -3, 1.0, fo=0.08)],
        [L('TOYS Squeaky Chicken, Noise, One Long Squeal, High 07', 0.425, 0.2, 0, 0, 1.3, fo=0.04), L('TOYS Squeaky Chicken, Noise, One Long Squeal, High 07', 0.9, 0.22, 0.18, -2, 1.2, fo=0.08)]]),
    # New names (no synth version): cars and city air.
    'car_crush': dict(ch=1, len=1.7, target=-10.0, v=[
        [L(CHASSIS, 11.6, 1.5, fo=0.6), L(GLASS, 0.16, 0.9, 0.03, -7, fo=0.4), L(THUD, 0, 0.17, g=-2, rate=0.8)],
        [L(CAR, 0.72, 1.6, fo=0.6), L(METAL3, 0.165, 0.5, 0, -4), dict(alarm=(0.45, 1.6), at=0, g=-13, pan=0)]]),
    'amb_city': dict(ch=1, kb=48, loop=12.0, xf=1.5, target=-16.0, v=[[L('AMB CITY Terrace Distant Rumble Traffic', 37.0, 13.6, hp=70)]]),
    'amb_winter': dict(ch=1, kb=56, loop=14.0, xf=1.8, target=-16.0, v=[[
        L('WEATHER WIND Mountain Slope, Strong', 2.0, 15.9, hp=110), L('EFX SD Wind Soft Whistling Gusts 04', 12.0, 15.9, g=-1, hp=250), dict(sleigh=True, at=0, g=-9, pan=0)]]),
}

# ------------------------------------------------------------------------------------------ tools


class Library:
    def __init__(self, lib, work):
        self.lib, self.cache, self.synth = lib, os.path.join(work, 'src'), os.path.join(work, 'synth')
        os.makedirs(self.cache, exist_ok=True)
        self.index, self.used = None, {}

    def find(self, part):
        if self.index is None:
            self.index = []
            for z in sorted(glob.glob(os.path.join(self.lib, '*.zip'))):
                with zipfile.ZipFile(z) as f:
                    self.index += [(z, n) for n in f.namelist() if n.lower().endswith('.wav')]
        hits = [(z, n) for z, n in self.index if part.lower() in os.path.basename(n).lower()]
        if len(hits) != 1:
            raise SystemExit(f'{part}: {len(hits)} matches')
        return hits[0]

    def path(self, part):
        z, n = self.find(part)
        self.used[part] = n
        p = os.path.join(self.cache, os.path.basename(n))
        if not os.path.exists(p):
            with zipfile.ZipFile(z) as f, open(p, 'wb') as o:
                o.write(f.read(n))
        return p

    def read(self, part, a, d):
        if part.startswith('synth:'):
            fs = sorted(glob.glob(os.path.join(self.synth, part[6:] + '-0-[01].f32')))
            x = np.mean([np.fromfile(f, '<f4') for f in fs], 0).astype(float)
            i = int(a * SR)
            return x[i:i + int(d * SR)] if d else x[i:]
        p = self.path(part)
        sr = sf.info(p).samplerate
        x, _ = sf.read(p, start=int(a * sr), frames=int(d * sr) if d else -1, always_2d=True)
        x = x[:, :2].mean(1)
        q = Fraction(SR, sr)
        return resample_poly(x, q.numerator, q.denominator) if sr != SR else x


def filt(x, kind, fc, order=2):
    return sosfilt(butter(order, fc, kind, fs=SR, output='sos'), x)


def fades(x, fi, fo):
    x = x.copy()
    a, b = min(len(x), int(fi * SR)), min(len(x), int(fo * SR))
    if a: x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b: x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def level(x):
    """Bring the loudest 100 ms to a fixed RMS so layer gains mean the same for every source."""
    w = min(len(x), int(0.1 * SR))
    c = np.cumsum(np.r_[0, x ** 2])
    return x * 0.2 / (np.sqrt((c[w:] - c[:-w]).max() / w) + 1e-9)


def alarm(t0, t1):
    """Car alarm chirps (synthesized: the library's alarm is a steady tone)."""
    t = np.arange(int(t1 * SR)) / SR
    on = (t > t0) & (((t - t0) * 5.2) % 1 < 0.55)
    env = uniform_filter1d(on.astype(float), int(0.008 * SR))
    return np.sign(np.sin(2 * np.pi * np.cumsum(np.where(((t - t0) * 2.6) % 1 < 0.5, 1560, 1180)) / SR)) * env


def sleigh(dur):
    """Sleigh bells, far away: two soft passes of small inharmonic jingles (synthesized)."""
    r = np.random.default_rng(12)
    n = int(dur * SR)
    out = np.zeros(n)
    for start, beats in ((2.0, 14), (8.6, 12)):
        for b in range(beats):
            swell = np.sin(np.pi * (b + 0.5) / beats)
            for _ in range(7):
                i = int((start + b * 0.29 + r.uniform(0, 0.035)) * SR)
                t = np.arange(min(n - i, int(0.3 * SR))) / SR
                f = r.uniform(2900, 6200)
                out[i:i + len(t)] += swell * r.uniform(0.3, 1) * (1 if b % 2 == 0 else 0.6) * np.exp(-t * r.uniform(16, 30)) * (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.48 * t))
    return filt(out, 'lowpass', 7000)


def layer(lib, s):
    if 'tone' in s:
        f0, f1, dur, speed, decay = s['tone']
        t = np.arange(int(dur * SR)) / SR
        x = np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * speed)) / SR) * np.exp(-t * decay) * np.minimum(1, t / 0.002)
        x = fades(x, 0, 0.04)
    elif 'alarm' in s: x = alarm(*s['alarm'])
    elif 'sleigh' in s: x = sleigh(14.0 + 1.8)
    else:
        x = lib.read(s['src'], s['a'], s['d'])
        if s['rate'] != 1:
            q = Fraction(1 / s['rate']).limit_denominator(60)
            x = resample_poly(x, q.numerator, q.denominator)
        if s['hp']: x = filt(x, 'highpass', s['hp'])
        if s['lp']: x = filt(x, 'lowpass', s['lp'], 4)
        x = fades(x, s['fi'], s['fo'])
    return level(x) * 10 ** (s['g'] / 20)


def room(chs, wet, dur, seed=3):
    r = np.random.default_rng(seed)
    out = []
    for c in chs:
        t = np.arange(int(dur * SR)) / SR
        ir = filt(filt(r.standard_normal(len(t)) * np.exp(-t * 6.5 / dur), 'lowpass', 4200), 'highpass', 180)
        ir = np.r_[np.zeros(int(0.018 * SR)), ir / np.sqrt((ir ** 2).sum())]
        out.append(c + wet * fftconvolve(c, ir)[:len(c)] * 1.6)
    return out


def k_weight(x):
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = np.tan(np.pi * f0 / SR); Vh = 10 ** (G / 20); Vb = Vh ** 0.4996667741545416; a0 = 1 + K / Q + K * K
    x = lfilter([(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], x)
    f0, Q = 38.13547087602444, 0.5003270373238773
    K = np.tan(np.pi * f0 / SR); a0 = 1 + K / Q + K * K
    return lfilter([1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], x)


def loudness(chs, win=0.4):
    """Loudest 400 ms (LUFS, ITU-R BS.1770). Mono counts as heard from two speakers, as in the game."""
    chs = [np.pad(np.asarray(c, float), (int(win * SR),) * 2) for c in chs]
    p = sum(k_weight(c) ** 2 for c in (chs * 2 if len(chs) == 1 else chs))
    c, w = np.cumsum(p), int(win * SR)
    return float(-0.691 + 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12))


def true_peak(chs):
    return float(20 * np.log10(max(np.abs(resample_poly(np.asarray(c, float), 4, 1)).max() for c in chs) + 1e-9))


def limit(chs, gain, ceil=0.82, wrap=False):
    """Soft saturation, then a 3 ms look-ahead limiter shared by both channels."""
    mode = 'wrap' if wrap else 'nearest'
    chs = [np.tanh(c * gain * 0.7) / 0.7 for c in chs]
    peak = np.maximum.reduce([np.abs(c) for c in chs])
    w = int(0.003 * SR)
    red = uniform_filter1d(minimum_filter1d(np.minimum(1, ceil / (peak + 1e-9)), 2 * w + 1, mode=mode), w, mode=mode)
    return [np.clip(c * red, -ceil, ceil) for c in chs]


def match(chs, target, wrap=False, cap=10):
    """Raise the gain into the limiter until the effect is as loud as the one it replaces."""
    lo, hi = -40.0, float(cap)
    for _ in range(18):
        mid = (lo + hi) / 2
        if loudness(limit(chs, 10 ** (mid / 20), wrap=wrap)) < target: lo = mid
        else: hi = mid
    return limit(chs, 10 ** (hi / 20), wrap=wrap), hi


def build(lib, name, spec, layers, target):
    if 'loop' in spec:
        n, x = int(round(spec['loop'] * SR)), int(spec['xf'] * SR)
        mix = np.zeros(n)
        for s in layers:
            y = layer(lib, {**s, 'fi': 0, 'fo': 0} if 'src' in s else s)
            if s.get('src', '').startswith('synth:'):
                y = np.tile(y, 3)[:n] if n % len(y) == 0 else np.tile(y, 3)[:n + x]
            if len(y) >= n + x:  # equal-power cross-fade of the tail onto the start
                w = np.linspace(0, np.pi / 2, x)
                y[:x] = y[:x] * np.sin(w) + y[n:n + x] * np.cos(w)
            elif len(y) < n: raise SystemExit(f'{name}: loop source too short {len(y) / SR:.2f}')
            mix += y[:n]
        chs, drive = match([mix], target, True, spec.get('cap', 10))
        p = int(LOOP_PAD * SR)
        return [np.r_[c[-p:], c, c[:2 * p]] for c in chs], drive
    n = int(spec['len'] * SR)
    chs = [np.zeros(n) for _ in range(spec['ch'])]
    for s in layers:
        y, i = layer(lib, s), int(s['at'] * SR)
        y = y[:n - i]
        for c, side in zip(chs, (-1, 1) if spec['ch'] == 2 else (0,)):
            # Stereo width: pan plus a few samples of delay between the sides.
            j = i + (int(0.0004 * SR * 10 * abs(s['pan'])) if side * s['pan'] < 0 else 0)
            c[j:j + len(y)] += y[:n - j] * (1 + side * s['pan'] * 0.6)
    if spec.get('room'): chs = room(chs, *spec['room'])
    chs = [filt(c, 'highpass', spec.get('hp', 32)) for c in chs]
    chs, drive = match(chs, target, False, spec.get('cap', 10))
    if spec.get('shape'): chs = [c * np.interp(np.arange(n) / SR, *zip(*spec['shape'])) for c in chs]
    return [fades(c, 0.001, spec.get('out', min(0.5, spec['len'] * 0.25))) for c in chs], drive


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lib', required=True)
    ap.add_argument('--work', required=True)
    ap.add_argument('names', nargs='*')
    a = ap.parse_args()
    lib = Library(a.lib, a.work)
    os.makedirs(OUT, exist_ok=True)
    rows, total = [], 0
    for name, spec in E.items():
        if a.names and name not in a.names: continue
        old = []
        for f in sorted(glob.glob(os.path.join(lib.synth, f'{name}-[0-9]-0.f32'))):
            old.append([np.fromfile(g, '<f4') for g in sorted(glob.glob(f[:-5] + '[01].f32'))])
        target = float(np.mean([loudness(o) for o in old])) if old else spec['target']
        for v, layers in enumerate(spec['v']):
            wav, mp3 = os.path.join(a.work, f'{name}_{v}.wav'), os.path.join(OUT, f'{name}_{v}.mp3')
            back, trim = os.path.join(a.work, 'back.wav'), 1.0
            # LAME scales by 0.95 (-0.45 dB), so aim that much higher; if its peaks overshoot, turn the whole file down.
            chs, drive = build(lib, name, spec, layers, target + 0.45 + spec.get('mix', 0))
            for _ in range(4):
                sf.write(wav, np.stack(chs, 1) * trim, SR, subtype='PCM_16')
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f"{spec.get('kb', 96)}k", mp3], check=True)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-c:a', 'pcm_f32le', back], check=True)
                y = sf.read(back, always_2d=True)[0].T
                if true_peak(y) < -0.6: break
                trim *= 10 ** (-(true_peak(y) + 0.8) / 20)
            total += os.path.getsize(mp3)
            rows.append(dict(name=name, v=v, old=round(target, 1), new=round(loudness(y), 1), peak=round(true_peak(y), 1), drive=round(drive, 1), sec=round(y.shape[1] / SR, 2), kb=round(os.path.getsize(mp3) / 1024, 1)))
            r = rows[-1]
            print(f"{name}_{v:<2} old {r['old']:6} new {r['new']:6} peak {r['peak']:5} dBTP  drive {r['drive']:5} dB  {r['sec']} s  {r['kb']} KB", flush=True)
    print(f'{len(rows)} files, {total / 1024:.0f} KB')
    if not a.names:
        json.dump(dict(rows=rows, sources=sorted(set(lib.used.values()))), open(os.path.join(a.work, 'report.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
