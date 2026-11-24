// The detail pages are one file route, app/health/[metric].jsx, opened from the Home tiles with metricHref(). The route has to be registered
// with the stack, the bottom navigation has to stay on it (under the Health tab), and each Home tile has to open it.
import fs from 'fs';
import path from 'path';
import { showsBottomNavigation } from '../lib/bottomNavigationRoutes';
import { METRIC_KEYS, metricHref } from '../lib/metricInfo';

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

describe('the route', () => {
  it('is a file at app/health/[metric].jsx, next to the Health tab\'s own app/health.jsx', () => {
    expect(fs.existsSync(path.join(__dirname, '..', 'app', 'health', '[metric].jsx'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '..', 'app', 'health.jsx'))).toBe(true);
  });

  it('is registered with the stack once', () => {
    const layout = read('app/_layout.jsx');
    expect(layout.match(/<Stack\.Screen name="health\/\[metric\]" \/>/g)).toHaveLength(1);
  });

  it('keeps the bottom navigation on every detail page', () => {
    for (const key of METRIC_KEYS) {
      const { pathname, params } = metricHref(key);
      expect(showsBottomNavigation(pathname.replace('[metric]', params.metric))).toBe(true);
    }
  });
});

describe('the Home tiles', () => {
  const hq = read('app/hq.jsx');

  it('open each page with its link, once each', () => {
    for (const key of METRIC_KEYS) {
      expect(hq.match(new RegExp(`router\\.push\\(metricHref\\('${key}'\\)\\)`, 'g'))).toHaveLength(1);
      expect(hq.match(new RegExp(`testID="view-more-${key}"`, 'g'))).toHaveLength(1);
    }
  });

  it('import the link from lib/metricInfo', () => {
    expect(hq).toContain("import { metricHref } from '@/lib/metricInfo';");
  });
});
