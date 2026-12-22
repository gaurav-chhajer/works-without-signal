const { execFileSync } = require('node:child_process');
const ghPages = require('gh-pages');

// GitHub project sites serve assets under the repository name.
execFileSync(
  process.execPath,
  [require.resolve('expo/bin/cli'), 'export', '--platform', 'web'],
  {
    stdio: 'inherit',
    env: { ...process.env, FIELDNOTE_BASE_URL: '/works-without-signal' },
  }
);

ghPages.publish('dist', { nojekyll: true }, (error) => {
  if (error) {
    console.error(error);
    process.exitCode = 1;
  } else {
    console.log('Published web build to gh-pages.');
  }
});
