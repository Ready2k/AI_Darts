// How long a match is: the most legs it can take. Offered for every game.
export const LENGTHS = [[1, 'One game'], [3, 'Best of 3'], [5, 'Best of 5']]
// Sets are made of those legs, so they are only offered with more than one.
export const SETS = [[1, 'No sets'], [3, 'Best of 3'], [5, 'Best of 5']]

// Every game on offer, grouped as the menus show it. Phones list the same ones;
// src/party.py holds the rules a phone starts each of them with.
export const GAMES = [
  ['House classics', [
    ['301', 'Quick race to zero'],
    ['501', 'The championship classic'],
    ['701', 'For the long haul'],
  ]],
  ['Crowd pleasers', [
    ['Cricket', 'Close 20 to 15 and bull, own the board'],
    ['Killer', 'Take lives, last one standing. Best with 3+'],
    ['Shanghai', 'Single, double, treble: instant glory'],
    ['Around the Clock', '1 to 20 then bull, first one home'],
    ['Count Up', 'Pile it high, biggest total takes it'],
  ]],
  ['Pub legends', [
    ['Halve It', 'Miss the target, lose half your score'],
    ['Gotcha', 'Exact score wins. Catch ’em, reset ’em'],
    ['Baseball', 'Nine innings of runs, extras on a tie'],
    ["Bob's 27", 'The doubles gauntlet: survive or bust'],
    ['Scram', 'One blocks, one scores, then swap. 2 players'],
  ]],
]
