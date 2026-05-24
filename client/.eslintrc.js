module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  extends: [
    "react-app",
    "plugin:compat/recommended",
    "prettier",
    "plugin:jsx-a11y/recommended",
  ],
  plugins: ["jest", "compat", "no-only-tests", "@typescript-eslint", "jsx-a11y"],
  settings: {
    "import/resolver": "webpack",
    polyfills: [
      "document.body",
      "Notification",
    ],
  },
  env: {
    browser: true,
    node: true,
  },
  rules: {
    "no-debugger": process.env.NODE_ENV === "production" ? 2 : 0,
    "import/no-anonymous-default-export": "off",
    "jest/expect-expect": "off",
    "jsx-a11y/anchor-is-valid": [
      "off",
      {
        components: ["Link"],
        aspects: ["noHref", "invalidHref", "preferButton"],
      },
    ],
    "jsx-a11y/no-redundant-roles": "error",
    "jsx-a11y/no-autofocus": "off",
    "jsx-a11y/click-events-have-key-events": "off",
    "jsx-a11y/no-static-element-interactions": "off",
    "jsx-a11y/no-noninteractive-element-interactions": "off",
    "no-console": ["warn", { allow: ["warn", "error"] }],
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "antd",
            message: "Please use 'import XXX from antd/lib/XXX' import instead.",
          },
          {
            name: "antd/lib",
            message: "Please use 'import XXX from antd/lib/XXX' import instead.",
          },
        ],
      },
    ],
  },
  overrides: [
    {
      files: ["*.ts", "*.tsx", ".*.ts", ".*.tsx"],
      extends: ["plugin:@typescript-eslint/recommended"],
      rules: {
        "@typescript-eslint/explicit-function-return-type": "off",
        "@typescript-eslint/no-explicit-any": "off",
        "no-useless-constructor": "off",
        "@typescript-eslint/no-useless-constructor": "error",
        camelcase: "off",
        "@typescript-eslint/ban-types": ["error", { types: { "{}": false } }],
      },
    },
    {
      files: ["**/cypress/**/*.js"],
      extends: ["plugin:cypress/recommended"],
      plugins: ["cypress", "chai-friendly"],
      env: {
        "cypress/globals": true,
      },
      rules: {
        "no-redeclare": "off",
        "cypress/unsafe-to-chain-command": "off",
        "func-names": ["error", "never"],
        "no-unused-expressions": "off",
        "chai-friendly/no-unused-expressions": "error",
      },
    },
    {
      files: ["client/app/pages/dashboards/hooks/*.{js,jsx,ts,tsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["../components/*", "./components/*", "@/components/*"],
                message: "hooks/ 不能 import components/，hooks 应保持纯逻辑，不依赖 UI 组件。请将 UI 相关逻辑移到组件层。",
              },
              {
                group: ["../dialogs/*", "./dialogs/*"],
                message: "hooks/ 不能 import dialogs/，对话框编排属于 UI 层。请在页面或组件层调用 dialog hook。",
              },
            ],
          },
        ],
      },
    },
    {
      files: ["client/app/pages/dashboards/components/dashboard-edit/*.{js,jsx,ts,tsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["../../DashboardPage", "../../PublicDashboardPage", "../../hooks/useDashboard"],
                message: "components/dashboard-edit/ 不能反向 import 页面入口或主 hook，避免循环依赖。请通过 props 或 context 传递所需数据。",
              },
            ],
          },
        ],
      },
    },
  ],
};
