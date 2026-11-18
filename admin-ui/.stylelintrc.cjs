module.exports = {
  extends: ['stylelint-config-standard-scss'],
  plugins: ['stylelint-selector-bem-pattern'],
  rules: {
    'selector-class-pattern': null,
    'custom-property-pattern': null,
    'plugin/selector-bem-pattern': {
      preset: 'bem',
    },
    'scss/at-rule-no-unknown': [
      true,
      {
        ignoreAtRules: ['use', 'forward'],
      },
    ],
    'max-nesting-depth': 3,
  },
};
