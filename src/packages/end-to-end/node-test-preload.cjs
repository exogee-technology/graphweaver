// Load graphql through Node before tsx registers. tsx compiles an ES module that CommonJS
// requires into a copy of its own, so Graphweaver would get one graphql and Apollo Server,
// which is ES modules only, another. Loaded here first, both get Node's.
// It has to be require: that puts graphql in the CommonJS cache, which tsx checks first.
// oxlint-disable-next-line typescript/no-require-imports
require('graphql');
