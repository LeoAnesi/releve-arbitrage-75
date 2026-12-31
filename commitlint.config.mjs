/** Titre attendu : `type(portée): sujet`, par exemple `feat(recap): filtrer par gymnase`. */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: { 'header-max-length': [2, 'always', 72] },
};
