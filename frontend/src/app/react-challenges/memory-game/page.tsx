  /*
  Challenge: Memory Card Game

  Overview:
  Create a memory card game where cards are hidden, can be flipped to reveal matches, and track user clicks.

  Requirements:
  - Display a grid of hidden cards.
  - Shuffle the cards at the start of each new game.
  - Clicking a card reveals its content.
  - If two revealed cards match, keep them visible as matched.
  - If two revealed cards do not match, hide them again after 1 second.
  - Prevent clicking a third card while two non-matching cards are visible.
  - Include a reset button that hides all cards and resets the click counter.
  - Display the total number of clicks in the UI.
  - Add aria-labels 'Card visible' and 'Card hidden'.

  Notes:
  - Focus on managing the state of each card (hidden, revealed, matched).
  - Think about how to track clicks and update the counter as the user interacts.
  - Handle the timing of hiding non-matching cards carefully to avoid race conditions.
  - Make sure the UI updates correctly when the game is reset.
  - Tests check aria-labels, so make sure to add them.

  Tests:
  - renders all cards hidden initially
  - clicking a card shows it
  - matching cards remain visible and matched
  - non-matching cards hide after 1 second
  - cannot click a third card while two non-matching cards are visible
  - reset button hides all cards and resets clicks
  */

  'use client';

  import { Box, Typography,Button } from '@mui/material';

  import { useEffect, useRef, useState } from 'react';


  interface Card{
    id:number,
    value:string,
    isFlipped:boolean,
    isMatched:boolean
  }

  const createShuffleDeck=()=>{

  const cards=Array.from({length:6},(_,i)=>i+1);

  const duplicates=cards.map((item)=>( [item ,item]))

  const flattedarray=duplicates.flat()

  console.log(cards)

  console.log(duplicates)

  console.log(flattedarray)


  for (let i=flattedarray.length-1; i>0;i--){
      const j=Math.floor(Math.random()*(i+1));


  [flattedarray[i], flattedarray[j]] = [flattedarray[j], flattedarray[i]];
  }


  return flattedarray.map((num, index) => ({
    id: index,
    value: String(num),
    isFlipped: false,
    isMatched: false,
  }));

  }

  export default function MemoryGamePage() {



  const [cards,setCards]=useState<Card[]>([])

  const [selectedIds,setSelectedIds]=useState<number[]>([])

  const [clicks, setClicks] = useState<number>(0);

  const [isLocked, setIslocked] = useState<boolean>(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

useEffect(()=>{
setCards(createShuffleDeck())
return () => {
  if (timeoutRef.current) clearTimeout(timeoutRef.current);
};
},[])






const handleFlip=(id:number)=>{
if(isLocked) return
const countcard=cards.find((item)=> item.id === id);

if(countcard &&!countcard.isFlipped && !countcard.isMatched){
  setClicks((prev)=>prev+1)
}else {
  return
}




setSelectedIds((prev) => [...prev, id]);

const newSelectedIds = [...selectedIds, id];

if(newSelectedIds.length === 2){

const firstCard = cards.find((item) => item.id === newSelectedIds[0]);

const secondCard = cards.find((item) => item.id === newSelectedIds[1]);

if (firstCard?.value === secondCard?.value) {
  setCards((prev) =>
    prev.map((item) => {
      if (item.id === newSelectedIds[0] || item.id === newSelectedIds[1]) {
        return {
          ...item,
          isMatched: true,
        };
      }

      return item;
    })
  );
  

  setSelectedIds([]);
}else{
  setIslocked(true)
  timeoutRef.current = setTimeout(() => {
  setCards((prev) =>
    prev.map((item) => {
      if (
        item.id === newSelectedIds[0] ||
        item.id === newSelectedIds[1]
      ) {
        return {
          ...item,
          isFlipped: false,
        };
      }

      return item;
    })
  );

  setSelectedIds([]);
  setIslocked(false);
}, 1000);
}
}
setCards((prev)=>{
 return  prev.map((item)=>{
if(item.id === id && !item.isFlipped && !item.isMatched){
return {
  ...item,
  isFlipped:true
}
}
return item
  })
})


}





  const handleReset = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setCards(createShuffleDeck());
    setSelectedIds([]);
    setClicks(0);
    setIslocked(false);
  };

    return (
      <Box sx={{ p: 3, maxWidth: 420, mx: 'auto' }}>
        <Typography variant="h4" fontWeight="bold" gutterBottom>
          Memory Card Game
        </Typography>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h6">Clicks: {clicks}</Typography>
          <Button variant="contained" onClick={handleReset}>
            Reset
          </Button>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 2 }}>
          {cards.map((card) => {
            const isVisible = card.isFlipped || card.isMatched;
            return (
              <Button
                key={card.id}
                variant={isVisible ? 'contained' : 'outlined'}
                color={card.isMatched ? 'success' : 'primary'}
                aria-label={isVisible ? 'Card visible' : 'Card hidden'}
                onClick={() => handleFlip(card.id)}
                sx={{
                  height: 84,
                  fontSize: '1.5rem',
                  fontWeight: 'bold',
                  borderRadius: 2,
                }}
              >
                {isVisible ? card.value : '?'}
              </Button>
            );
          })}
        </Box>
      </Box>
    );
  }
