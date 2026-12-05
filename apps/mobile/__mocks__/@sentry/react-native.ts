export const init = jest.fn();
export const captureException = jest.fn();
export const addBreadcrumb = jest.fn();

const Sentry = { init, captureException, addBreadcrumb };

export default Sentry;
