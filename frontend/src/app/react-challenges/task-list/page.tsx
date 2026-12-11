/*
Challenge: Task List

Requirements:
- Add new tasks.
- A task is added when submitting the form (pressing Enter in the input or clicking the Add button).
- Delete existing tasks.
- Mark tasks as complete and toggle their completion status.
- Clear all completed tasks.
- The Clear button should only appear if there are completed tasks.

Notes:
- Consider how to manage the list of tasks in state efficiently.
- Think about how to conditionally render the Clear button only when needed.
- Remember to update the UI immediately when tasks are added, deleted, or toggled.
- Use keys properly when rendering lists in React to avoid unnecessary re-renders.

Tests:
- adds a task when submitting the form
- toggles task completion and apply line-through when checkbox is clicked
- deletes a task when delete button is clicked
- shows only 'Clear complete' button when there is at least one completed task
- clears completed tasks when 'Clear complete' is clicked
*/

'use client';

import { Box, TextField, Typography,Button,Checkbox } from '@mui/material';
import { useState } from 'react';


interface Task{
  id:number;
  text:string;
  completed:boolean
}


export default function TaskListPage() {

const [input,setInput]=useState("")
const [tasks, Settasks]=useState<Task[]>([])

const handleToggle=(id:number)=>{

Settasks((prev)=> prev.map((item)=> item.id === id ? {...item ,completed:!item.completed}:item ))


}


const handlesubmit=(e:React.FormEvent<HTMLFormElement>)=>{
e.preventDefault()

const newtask:Task={
  id:Date.now(),
  text:input,
  completed:false
}
if(!input.trim()) return
Settasks((prev)=> [...prev,newtask])
setInput("")
}


const hasCompleted=tasks.some((item)=> item.completed === true)



const handleClearCompleted=()=>{Settasks((prev)=>prev.filter((item)=> !item.completed))}


const handleDelete=(id:number)=>{

Settasks((prev)=> prev.filter((item)=> item.id !== id))

}
  return (
    <Box sx={{ p: 3  }}>
      <Typography variant="h4" fontWeight="bold">
        Task List Challenge
      </Typography>

<form onSubmit={handlesubmit}>
      <TextField type='text' value={input} onChange={(e)=>setInput(e.target.value)}/>


        <Button type='submit'>Add</Button>
</form>



 {tasks.map((item)=>(
  <Box  key={item.id} sx={{display:'flex' ,alignItems:'center'}}>
          <Checkbox checked={item.completed} onChange={()=>{handleToggle(item.id)}}/>
      <Typography sx={{textDecoration:item.completed ? 'line-through':'none'}}>{item.text}</Typography>
<Button onClick={()=>{handleDelete(item.id)}} color='error'>D</Button>
    </Box>


 ))}



{hasCompleted && <Button onClick={handleClearCompleted}>Clear</Button>}
    </Box>
  );
}
