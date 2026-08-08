/**
 * Amplify config for the off-chain orderbook engine (AWS AppSync GraphQL).
 * Mirrors apps/hestia/aws-exports.js but reads Vite env. Required for live market data.
 */
const awsmobile = {
  aws_project_region: import.meta.env.VITE_API_REGION || "ap-south-1",
  aws_appsync_graphqlEndpoint: import.meta.env.VITE_GRAPHQL_URL || "",
  aws_appsync_region: import.meta.env.VITE_API_REGION || "ap-south-1",
  aws_appsync_authenticationType: "AWS_LAMBDA",
  ssr: false,
};

export default awsmobile;
