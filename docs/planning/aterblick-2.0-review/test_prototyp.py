from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w in [320,390,768,1440]:
  page=b.new_page(viewport={'width':w,'height':900}); errors=[]; requests=[]
  page.on('pageerror',lambda e: errors.append(str(e)))
  page.on('request',lambda r: requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
  page.set_content((root/'prototyp.html').read_text())
  for label,n in [('30 dagar',8),('3 månader',24),('6 månader',48)]:
   btn=page.get_by_role('button',name=label,exact=True);btn.click();assert btn.get_attribute('aria-pressed')=='true';assert page.locator('#stats .num').first.inner_text()==str(n)
   assert page.locator('#period button[aria-pressed=true]').count()==1
   page.locator('details').first.evaluate('(el) => el.open=false');page.locator('summary').first.click();assert page.locator('details').first.get_attribute('open') is not None
   for mode in ['empty','limited','consent','error','guest','full']:
    page.locator('#mode').select_option(mode);assert page.locator('#content').is_visible()==(mode=='full');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.get_by_role('button',name='30 dagar',exact=True).focus();page.keyboard.press('Enter');assert page.locator('#stats .num').first.inner_text()=='8';assert page.locator('details[open]').count()==0
  page.get_by_role('button',name='6 månader',exact=True).click();page.locator('#mode').blur();assert not errors and not requests
  page.screenshot(path=str(root/'bilder'/f'{w}.png'),full_page=True);print(f'{w}: PASS – perioder, lägen, tangentbord, underlag, bredd, inga JS-fel eller HTTP-anrop');page.close()
 b.close()
