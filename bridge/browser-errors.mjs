/** Only application-authored browser diagnostics may be returned to the user. */
const reasons=new Map([
 ['The Windows session is locked, disconnected, or cannot be verified. Unlock it before trying again.', ['desktop-locked','Windows is locked or unavailable. I did not open your browser.']],
 ['The public YouTube search request failed.', ['youtube-lookup','The public YouTube search didn’t respond. I didn’t open a video.']],
 ['Windows could not focus the browser. No URL was entered.', ['browser-focus','Windows wouldn’t focus your browser, so I didn’t enter the link.']],
 ['Could not verify a new blank tab; no URL was entered.', ['blank-tab','I couldn’t confirm that a new blank tab opened, so I left the existing page alone.']],
 ['Browser address bar unavailable.', ['address-bar','I couldn’t access the browser’s address bar. No link was submitted.']],
 ['Could not focus the browser address bar.', ['address-focus','I couldn’t focus the browser’s address bar, so I didn’t enter the link.']],
 ['Browser focus changed; did not submit navigation.', ['focus-changed','Browser focus changed before I submitted the link. I didn’t retry.']],
 ['The regular browser did not respond. No alternate browser was opened.', ['browser-timeout','The browser didn’t respond. I didn’t open another browser.']],
 ['The normal-browser helper is unavailable.', ['helper-missing','The local browser helper didn’t start.']],
 ['The regular browser did not return a result.', ['helper-no-result','The local browser helper didn’t return a result. I didn’t retry.']],
 ['Windows could not open the default browser.', ['default-browser','Windows couldn’t open your default browser.']],
 ['The search did not return a verified YouTube watch link.', ['invalid-watch-link','The search didn’t return a verified YouTube video link, so I didn’t open it.']],
])
export function publicBrowserError(error){
 const candidate=typeof error==='string'?error:error?.message
 const found=reasons.get(candidate)
 return found?{code:found[0],text:found[1]}:null
}