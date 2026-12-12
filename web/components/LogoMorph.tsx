import type { CSSProperties } from 'react';

/** Outlines traced from the Rahelah camel logo and drawn for the truck, with the same number of points so one morphs into the other. */
const CAMEL = 'M142 247 144 233 139 222 126 218 115 210 107 200 95 194 83 190 70 194 56 195 44 190 37 179 30 170 27 157 32 146 39 134 41 121 52 114 60 104 71 99 84 97 97 95 112 95 125 94 137 88 147 82 159 76 173 77 186 77 200 78 212 83 225 80 238 77 249 80 249 93 248 107 242 119 238 130 243 143 246 155 251 167 252 181 254 194 253 208 254 222 253 236 254 249 254 263 255 276 260 288 265 300 275 311 286 316 299 320 310 315 321 309 331 302 337 291 345 281 351 270 359 259 367 249 376 240 386 232 396 225 407 218 419 215 431 208 442 202 452 192 460 181 465 169 474 159 484 150 493 142 504 136 511 139 511 154 511 168 511 182 511 196 511 210 511 224 511 238 511 252 511 267 511 281 511 295 511 309 511 323 511 337 511 351 511 365 511 379 511 394 511 408 511 422 506 432 502 444 496 455 488 467 479 477 469 486 458 494 447 500 434 505 425 511 411 511 397 511 383 511 369 511 354 511 340 511 326 511 324 499 319 487 312 476 298 474 286 471 273 468 260 464 248 460 236 454 225 446 214 440 204 432 197 421 189 410 182 399 175 388 170 376 166 364 164 350 160 338 158 325 153 313 147 301 145 288 143 274 142 261Z';
const TRUCK = 'M36 392 36 382 36 372 36 361 36 351 36 341 36 331 36 320 36 310 36 300 36 290 36 279 36 269 38 259 41 249 43 239 47 230 52 221 57 212 61 203 66 193 71 185 78 177 85 170 92 162 100 155 109 152 119 148 129 148 139 148 150 148 160 148 170 148 180 148 191 148 200 151 206 154 206 144 206 133 206 123 211 115 220 112 230 112 241 112 251 112 261 112 271 112 282 112 292 112 302 112 312 112 323 112 333 112 343 112 353 112 364 112 374 112 384 112 394 112 405 112 415 112 425 112 435 112 446 112 456 112 466 112 476 112 487 112 495 115 500 124 500 134 500 144 500 154 500 165 500 175 500 185 500 195 500 206 500 216 500 226 500 236 500 247 500 257 500 267 500 277 500 288 500 298 500 308 500 318 500 329 500 339 500 349 500 359 500 370 500 380 496 388 487 392 477 392 466 392 456 392 446 392 436 392 425 392 415 392 405 392 395 392 384 392 374 392 364 392 354 392 343 392 333 392 323 392 313 392 302 392 292 392 282 392 272 392 261 392 251 392 241 392 231 392 220 392 210 392 200 392 190 392 179 392 169 392 159 392 149 392 138 392 128 392 118 392 108 392 97 392 87 392 77 392 67 392 56 392 46 392Z';

/**
 * The Rahelah logo turning from the camel into a modern truck and back (8 s loop, pure SVG, no script).
 * The real logo picture shows at rest. With reduced motion only the still logo is shown.
 */
export default function LogoMorph({ size = 48, className = '', style, once }: { size?: number; className?: string; style?: CSSProperties; once?: boolean }) {
  const rep = once ? '1' : 'indefinite';
  const kt = '0;.2;.27;.42;.47;.66;.7;.85;.92;1';
  const D = '8s';
  return (
    <span className={`logo-morph ${className}`} style={{ width: size, height: size, ...style }} aria-hidden="true">
      <img className="lm-still" src="/logo.png" alt="" width={size} height={size} />
      <svg className="lm-anim" viewBox="0 0 512 512" width={size} height={size}>
        <defs><clipPath id="lm-tile"><rect width="512" height="512" rx="96" /></clipPath></defs>
        <g clipPath="url(#lm-tile)">
          <rect width="512" height="512" fill="#176B43" />
          {/* speed lines while it is a truck */}
          <g stroke="#9cc9ad" strokeWidth="10" strokeLinecap="round" opacity="0">
            <path d="M380 450h110M300 470h70M420 90h70" />
            <animate attributeName="opacity" values="0;0;0;0;.8;.8;0;0;0;0" keyTimes={kt} dur={D} repeatCount={rep} fill="freeze" />
            <animateTransform attributeName="transform" type="translate" values="40 0;-60 0" dur=".7s" repeatCount="indefinite" />
          </g>
          <path d={CAMEL} fill="#E9A54F" opacity="0">
            <animate attributeName="d" values={`${CAMEL};${CAMEL};${CAMEL};${TRUCK};${TRUCK};${TRUCK};${TRUCK};${CAMEL};${CAMEL};${CAMEL}`} keyTimes={kt} dur={D} repeatCount={rep} fill="freeze"
              calcMode="spline" keySplines=".4 0 .2 1;.4 0 .2 1;.6 0 .2 1;.4 0 .2 1;.4 0 .2 1;.4 0 .2 1;.4 0 .2 1;.6 0 .2 1;.4 0 .2 1" />
            <animate attributeName="opacity" values="0;0;1;1;1;1;1;1;0;0" keyTimes={kt} dur={D} repeatCount={rep} fill="freeze" />
          </path>
          {/* truck details: windscreen, side window, cargo stripe, headlight, wheels */}
          <g opacity="0">
            <animate attributeName="opacity" values="0;0;0;0;1;1;0;0;0;0" keyTimes={kt} dur={D} repeatCount={rep} fill="freeze" />
            <path d="M58 236 L84 192 L104 172 L112 236Z" fill="#104B35" />
            <rect x="124" y="172" width="58" height="56" rx="8" fill="#104B35" />
            <rect x="230" y="210" width="250" height="22" rx="11" fill="#176B43" opacity=".9" />
            <rect x="230" y="246" width="170" height="12" rx="6" fill="#176B43" opacity=".55" />
            <rect x="36" y="300" width="26" height="22" rx="6" fill="#FFF3D6" />
            {[118, 330, 432].map((cx) => (
              <g key={cx} transform={`translate(${cx} 400)`}>
                <circle r="50" fill="#1d2420" /><circle r="22" fill="#c9d2cc" />
                <g stroke="#1d2420" strokeWidth="6"><path d="M0 -20V20M-20 0H20" />
                  <animateTransform attributeName="transform" type="rotate" values="0;-360" dur=".6s" repeatCount="indefinite" /></g>
              </g>
            ))}
          </g>
          {/* the real logo at rest */}
          <image href="/logo.png" width="512" height="512">
            <animate attributeName="opacity" values="1;1;0;0;0;0;0;0;1;1" keyTimes={kt} dur={D} repeatCount={rep} fill="freeze" />
          </image>
        </g>
      </svg>
    </span>
  );
}
