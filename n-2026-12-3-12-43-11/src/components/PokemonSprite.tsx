import React, { useEffect, useMemo, useState } from 'react';
import { TERA_THEME } from '../data/pokemonData';
import type { Pokemon, PokemonType } from '../types/battle';

interface PokemonSpriteProps {
  mon: Pokemon;
  isBack: boolean;
  wrapRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
}

interface SpriteSource {
  url: string;
  classes: string[];
}

const renderTeraEmblem = (type: PokemonType | 0) => {
  switch (type) {
    case '전기':
      return <polygon points="44,12 31,31 41,31 35,48 50,27 40,27" fill="#fff" />;
    case '불꽃':
      return (
        <path
          d="M40 12 C48 21, 52 30, 46 39 C43 43, 37 43, 34 39 C29 32, 33 23, 38 19 C38 24, 41 25, 42 22 C43 18, 41 14, 40 12 Z"
          fill="#fff"
        />
      );
    case '물':
      return (
        <path
          d="M40 13 C47 24, 51 31, 47 38 C45 42, 35 42, 33 38 C29 31, 33 24, 40 13 Z"
          fill="#fff"
        />
      );
    case '얼음':
      return (
        <g stroke="#fff" strokeWidth="3" strokeLinecap="round">
          <line x1="40" y1="14" x2="40" y2="42" />
          <line x1="28" y1="21" x2="52" y2="35" />
          <line x1="52" y1="21" x2="28" y2="35" />
        </g>
      );
    case '풀':
      return (
        <g>
          <path
            d="M40 13 C50 18, 52 32, 40 41 C28 32, 30 18, 40 13 Z"
            fill="#fff"
          />
          <line x1="40" y1="18" x2="40" y2="39" stroke="rgba(22,163,74,0.75)" strokeWidth="2.2" />
        </g>
      );
    case '강철':
      return (
        <polygon
          points="40,14 51,21 51,34 40,41 29,34 29,21"
          fill="none"
          stroke="#fff"
          strokeWidth="3.2"
        />
      );
    case '고스트':
      return (
        <g>
          <path d="M26 28 Q40 16 54 28 Q40 40 26 28 Z" fill="#fff" />
          <circle cx="40" cy="28" r="4" fill="rgba(91,33,182,0.85)" />
        </g>
      );
    case '악':
      return (
        <path
          d="M44 15 A12 12 0 1 0 44 40 A9.5 9.5 0 1 1 44 15 Z"
          fill="#fff"
        />
      );
    case '페어리':
      return (
        <polygon
          points="40,13 43.5,24.5 55,28 43.5,31.5 40,43 36.5,31.5 25,28 36.5,24.5"
          fill="#fff"
        />
      );
    case '비행':
      return (
        <g fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="26,28 40,17 54,28" />
          <polyline points="30,36 40,28 50,36" />
        </g>
      );
    case '땅':
      return <polygon points="25,38 35,20 42,31 47,23 55,38" fill="#fff" />;
    default:
      return <polygon points="40,14 52,28 40,42 28,28" fill="#fff" />;
  }
};

export const PokemonSprite: React.FC<PokemonSpriteProps> = ({
  mon,
  isBack,
  wrapRef,
  className = '',
}) => {
  const sources = useMemo<SpriteSource[]>(() => {
    const bk = isBack;

    const gen5Ani: SpriteSource = {
      url: bk
        ? `https://play.pokemonshowdown.com/sprites/gen5ani-back/${mon.sd}.gif`
        : `https://play.pokemonshowdown.com/sprites/gen5ani/${mon.sd}.gif`,
      classes: [],
    };
    const gen5Static: SpriteSource = {
      url: bk
        ? `https://play.pokemonshowdown.com/sprites/gen5-back/${mon.sd}.png`
        : `https://play.pokemonshowdown.com/sprites/gen5/${mon.sd}.png`,
      classes: [mon.dm],
    };
    const gen5AniFrontFlip: SpriteSource = {
      url: `https://play.pokemonshowdown.com/sprites/gen5ani/${mon.sd}.gif`,
      classes: bk ? ['flip'] : [],
    };
    const gen5Front: SpriteSource = {
      url: `https://play.pokemonshowdown.com/sprites/gen5/${mon.sd}.png`,
      classes: bk ? ['flip', mon.dm] : [mon.dm],
    };
    const pokeApi: SpriteSource = {
      url: bk
        ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/${mon.id}.png`
        : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`,
      classes: [mon.dm],
    };
    const pokeApiFront: SpriteSource = {
      url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`,
      classes: bk ? ['flip', mon.dm] : [mon.dm],
    };

    return [gen5Ani, gen5Static, gen5AniFrontFlip, gen5Front, pokeApi, pokeApiFront];
  }, [mon.id, mon.sd, mon.dm, isBack]);

  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
  }, [mon.id, mon.sd, isBack]);

  const handleError = () => {
    setStep((prev) => prev + 1);
  };

  const current = sources[step];
  const teraType = mon.tt || mon.tp[0] || '노말';
  const teraTheme = TERA_THEME[teraType];

  const wrapClasses = [
    'sw',
    isBack ? 'sw-p' : 'sw-e',
    mon.tera ? 'tera' : '',
    mon.shadow ? 'shadow-mon' : '',
    mon.sts === 'FRZ' ? 'frz' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={wrapRef}
      className={wrapClasses}
      style={
        mon.tera
          ? ({
              '--s': mon.sc,
              '--tera-c1': teraTheme.primary,
              '--tera-c2': teraTheme.secondary,
            } as React.CSSProperties)
          : ({
              '--s': mon.sc,
            } as React.CSSProperties)
      }
    >
      <div className="absolute bottom-[2px] left-1/2 -translate-x-1/2 w-[82px] h-[16px] bg-slate-900/35 rounded-full z-0" />
      {mon.shadow && (
        <>
          <div className="shadow-wisp" />
          <div className="shadow-wisp" style={{ animationDelay: '0.65s' }} />
        </>
      )}
      <svg className="crown" viewBox="0 0 80 60" aria-hidden="true">
        <polygon
          points="40,2 53,24 76,20 60,44 20,44 4,20 27,24"
          fill={teraTheme.secondary}
          fillOpacity="0.9"
          stroke={teraTheme.primary}
          strokeWidth="2.5"
        />
        <polygon
          points="40,7 50,25 68,22 55,41 25,41 12,22 30,25"
          fill={teraTheme.primary}
          fillOpacity="0.32"
        />
        {renderTeraEmblem(teraType)}
      </svg>
      {current ? (
        <img
          src={current.url}
          alt={mon.nm}
          referrerPolicy="no-referrer"
          onError={handleError}
          className={current.classes.join(' ')}
          style={{ '--s': mon.sc } as React.CSSProperties}
        />
      ) : (
        <div
          className={`text-[64px] leading-none z-[1] ${mon.dm}`}
          role="img"
          aria-label={mon.nm}
        >
          {mon.em}
        </div>
      )}
    </div>
  );
};
