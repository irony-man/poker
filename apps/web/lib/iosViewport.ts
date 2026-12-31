/**
 * iOS Home Screen layout helpers.
 * Safari tabs keep the normal dvh shell; standalone web apps need safe-area
 * padding and a viewport height that matches what WebKit actually paints.
 */

export type SafeTopInput = {
  standalone: boolean;
  safeTop: number;
  screenHeight: number;
  innerHeight: number;
};

/** True when this window is an installed Home Screen / standalone web app. */
export function isStandaloneWindow(
  nav: { standalone?: boolean } | undefined,
  matchMedia?: (query: string) => { matches: boolean },
): boolean {
  if (nav?.standalone === true) return true;
  if (!matchMedia) return false;
  return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
}

/**
 * Extra top padding for chrome that sits on the screen edge.
 * Some iOS Home Screen installs already letterbox the web view below the
 * status bar while still reporting env(safe-area-inset-top). Padding again
 * would leave a second empty band, so skip the inset when the viewport is
 * already shorter than the screen by about that amount.
 */
export function resolveSafeTopPx(input: SafeTopInput): number {
  const safeTop = Number.isFinite(input.safeTop) ? Math.max(0, input.safeTop) : 0;
  if (!input.standalone || safeTop <= 0) return safeTop;
  const shortfall = input.screenHeight - input.innerHeight;
  if (shortfall >= safeTop - 1) return 0;
  return safeTop;
}

/** Inline boot script: runs before paint so the Home Screen shell does not jump. */
export const IOS_VIEWPORT_BOOT_SCRIPT = `(function(){
  var root=document.documentElement;
  function standalone(){
    try{
      if(window.navigator.standalone===true)return true;
      return window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: fullscreen)').matches;
    }catch(e){return false;}
  }
  function ios(){
    var ua=navigator.userAgent||'';
    if(/iP(hone|ad|od)/.test(ua))return true;
    return navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
  }
  function inset(edge){
    var probe=document.createElement('div');
    probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;padding-'+edge+':env(safe-area-inset-'+edge+',0px)';
    (document.body||root).appendChild(probe);
    var value=parseFloat(getComputedStyle(probe).getPropertyValue('padding-'+edge))||0;
    probe.remove();
    return value;
  }
  function sync(){
    var isStandalone=standalone();
    root.classList.toggle('is-standalone',isStandalone);
    root.classList.toggle('ios-standalone',isStandalone&&ios());
    var safeTop=0;
    var safeRight=0;
    var safeBottom=inset('bottom');
    var safeLeft=0;
    if(isStandalone){
      safeTop=inset('top');
      safeRight=inset('right');
      safeLeft=inset('left');
      if(safeTop>0&&(window.screen.height-window.innerHeight)>=safeTop-1)safeTop=0;
    }
    root.style.setProperty('--safe-top',safeTop+'px');
    root.style.setProperty('--safe-right',safeRight+'px');
    root.style.setProperty('--safe-bottom',safeBottom+'px');
    root.style.setProperty('--safe-left',safeLeft+'px');
    if(isStandalone&&ios()){
      var vv=window.visualViewport;
      var height=Math.round((vv&&vv.height)||window.innerHeight||0);
      var top=Math.round((vv&&vv.offsetTop)||0);
      if(height>0)root.style.setProperty('--app-height',height+'px');
      root.style.setProperty('--app-top',top+'px');
    }else{
      root.style.removeProperty('--app-height');
      root.style.removeProperty('--app-top');
    }
  }
  sync();
  window.addEventListener('resize',sync);
  window.addEventListener('orientationchange',sync);
  window.addEventListener('pageshow',sync);
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize',sync);
    window.visualViewport.addEventListener('scroll',sync);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync);
})();`;
