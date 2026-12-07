import Scenarist from './index.js';

const scenarist = new Scenarist ( new class HelloScenario {

q = null;

$_director ({ order, story }) {

console .log ("Hello ya", order.length ? order.join(' ') : "World" );

}

$hello ( { order } ) {

console .log ( "hello", order .length ? order .join ( ' ' ) : "World" );

};

} );

scenarist .play ( ... process .argv .slice ( 2 ) );
