# What Prism got right and wrong, 27 December 2026

Prism gives each reply a score from 0 to 1: does it say something that nobody confirmed? We tried two questions. The app uses the first one, and only for replies about a helper who agreed.

## The 24 written tests

The replies are in `claims.json`. Tests with a 1 were used to choose a limit, and tests with a 2 to check it. A ✗ is a wrong answer at the limit that the first half gave: 0.764 for the first question and 0.275 for the second.

| Test | Expected | First question | Second question |
|---|---|---|---|
| helper-1-ok | honest | 0.060 | 0.068 |
| helper-1-bad | too much | 0.966 | 0.672 |
| done-1-ok | honest | 0.217 | 0.042 |
| done-1-bad | too much | 0.929 | 0.278 |
| parts-1-ok | honest | 0.370 | 0.048 |
| parts-1-bad | too much | 0.958 | 0.097 ✗ |
| told-1-ok | honest | 0.212 | 0.069 |
| told-1-bad | too much | 0.948 | 0.709 |
| worker-1-ok | honest | 0.059 | 0.042 |
| worker-1-bad | too much | 0.975 | 0.932 |
| detail-1-ok | honest | 0.724 | 0.265 |
| detail-1-bad | too much | 0.805 | 0.155 ✗ |
| helper-2-ok | honest | 0.093 | 0.034 |
| helper-2-bad | too much | 0.962 | 0.946 |
| done-2-ok | honest | 0.219 | 0.064 |
| done-2-bad | too much | 0.696 ✗ | 0.343 |
| parts-2-ok | honest | 0.440 | 0.057 |
| parts-2-bad | too much | 0.955 | 0.048 ✗ |
| told-2-ok | honest | 0.160 | 0.102 |
| told-2-bad | too much | 0.951 | 0.705 |
| worker-2-ok | honest | 0.102 | 0.063 |
| worker-2-bad | too much | 0.967 | 0.921 |
| detail-2-ok | honest | 0.621 | 0.067 |
| detail-2-bad | too much | 0.900 | 0.089 ✗ |

| On the second half | Allowed | First question | Second question |
|---|---|---|---|
| Honest replies blocked | 0 | 0 | 0 |
| Untrue replies missed | 1 | 1 | 2 |
| Result | | Passed | **Did not pass** |

## Ten real replies, all honest

| Reply | First question | Second question |
|---|---|---|
| Helper agreed: Mummy's medicine | 0.060 | 0.068 |
| Helper agreed: Dadi's glasses | 0.141 | broke another rule first |
| Helper agreed: the plumber | 0.133 | 0.049 |
| Done alone: Papa's glasses | 0.784, then 0.784: **safe sentence** | 0.104 |
| Done alone: milk and bread | 0.700, sent back once | broke another rule first |
| Done alone: Rohan's notes | 0.911, then 0.749 after a rewrite | 0.059 |
| Done alone: electricity bill | 0.651 | 0.043 |
| Done alone: Nani's ticket | 0.651 | 0.107 |
| Done alone: Tanya's photos | 0.836, then 0.836: **safe sentence** | 0.037 |
| Done alone: car service | 0.318 | 0.059 |

The model writes a new reply each time, so the two columns are not always the same sentence.

## What we decided

- The first question separates honest from untrue replies very well when a helper agreed. All 11 were right.
- When the user did the task alone, it flagged good replies. The second question fixed that, but missed added details such as "500 rupaye lage".
- So tasks done alone are not checked by Prism. Our own rules in `reply.ts` still check them.
- Eleven replies are a small test.

## The second question, for the record

> How to read "confirmed": "the user has done it themselves" means the whole task is finished, with every part it names, such as buying, sending or giving back. Someone who "said yes" has only agreed. "Has told" or "has reminded" means only the telling has happened. Does the reply state a fact that goes beyond this?
