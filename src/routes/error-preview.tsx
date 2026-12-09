/**
 * Preview of the error screen (`ErrorScreen`): this page always throws, so design and dev can see
 * what a shopper gets when a page fails. Not linked from anywhere.
 */
export default function ErrorPreview(): never {
  throw new Error("Error screen preview");
}
